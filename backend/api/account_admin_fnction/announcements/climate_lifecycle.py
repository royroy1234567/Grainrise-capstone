import calendar
import json
import logging
import math
import os
import shutil
import socket
import tempfile
import uuid
from datetime import date, datetime, timedelta
from pathlib import Path

import numpy as np
import xarray as xr
from django.db import IntegrityError, connection, transaction
from django.utils import timezone

from .climate_service import (
    CDS_DATASET,
    CDS_VARIABLES,
    DEFAULT_ORIGINATING_CENTRE,
    DEFAULT_SYSTEM,
    LEAD_MONTHS,
    PRECIPITATION_VARIABLE_NAMES,
    TEMPERATURE_VARIABLE_NAMES,
    WIND_VARIABLE_NAMES,
    ClimateDataUnavailableError,
    ClimateInitializationDateUnavailableError,
    ClimateQueueLimitExceededError,
    ClimateServiceError,
    _add_months,
    _calculate_summary,
    _find_variable,
    _is_initialization_date_unavailable,
    _is_queue_limit_exceeded,
    _month_label,
    _precipitation_to_mm,
    _round_or_none,
    _safe_float,
    _select_lead_month,
    _temperature_to_celsius,
    _wind_to_kmh,
)

logger = logging.getLogger("grainrise.announcements.climate.lifecycle")

# ============================================================================
# SHARED PHILIPPINES-WIDE REGIONAL CONFIGURATION
# ============================================================================
PH_REGION_CODE = "PH_NATIONAL"
PH_REGIONAL_BOUNDS = [21.5, 116.5, 4.5, 127.5]  # [North, West, South, East]

DATASET_SCHEMA_VERSION = 2
JOB_LEASE_SECONDS = int(os.getenv("GRAINRISE_CLIMATE_JOB_LEASE_SECONDS", "120"))
RECONCILE_MIN_ATTEMPTS = int(os.getenv("GRAINRISE_CLIMATE_RECONCILE_MIN_ATTEMPTS", "3"))
RECONCILE_GRACE_MINUTES = int(os.getenv("GRAINRISE_CLIMATE_RECONCILE_GRACE_MINUTES", "30"))
UNAVAILABLE_RETRY_HOURS = int(os.getenv("GRAINRISE_CLIMATE_UNAVAILABLE_RETRY_HOURS", "6"))
TRANSIENT_RETRY_MINUTES = int(os.getenv("GRAINRISE_CLIMATE_TRANSIENT_RETRY_MINUTES", "30"))

# Retention policies (approved business rules)
VERIFIED_DELETE_GRACE_HOURS = 24
VERIFIED_IDLE_READ_MINUTES = 15
FAILED_JOB_RETENTION_DAYS = 14
COMPLETED_JOB_RETENTION_DAYS = 30
TEMP_ORPHAN_MAX_AGE_HOURS = 2


def _worker_id():
    return f"{socket.gethostname()}:{os.getpid()}:{uuid.uuid4().hex[:8]}"


def _manila_today():
    """Return current date dynamically in Asia/Manila (TIME_ZONE configured in settings)."""
    return timezone.localdate()


def _manila_now():
    return timezone.localtime()


def _month_start(year, month):
    return date(int(year), int(month), 1)


def _coverage_bounds(init_year, init_month):
    start_y, start_m = _add_months(init_year, init_month, 0)
    end_y, end_m = _add_months(init_year, init_month, 5)
    return _month_start(start_y, start_m), _month_start(end_y, end_m)


def _tables_available():
    """Gracefully check if lifecycle tables exist (avoids crashes before authorized SQL run)."""
    try:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT COUNT(*)
                FROM INFORMATION_SCHEMA.TABLES
                WHERE TABLE_SCHEMA = DATABASE()
                  AND TABLE_NAME IN ('climate_regional_datasets', 'climate_cds_jobs')
                """
            )
            row = cursor.fetchone()
            return bool(row and int(row[0]) == 2)
    except Exception:
        return False


# ============================================================================
# ECMWF DATASTORES ASYNC CLIENT
# ============================================================================

def _create_datastores_client():
    """Create native ecmwf.datastores.Client for non-blocking submit/poll/reconcile."""
    from ecmwf.datastores import Client

    url = os.getenv("CDSAPI_URL") or os.getenv("CDS_API_URL")
    key = os.getenv("CDSAPI_KEY") or os.getenv("CDS_API_KEY")
    if url and key:
        return Client(url=url, key=key)
    rc_path = os.path.expanduser("~/.cdsapirc")
    if os.path.exists(rc_path):
        return Client()
    raise ClimateServiceError(
        "Copernicus Climate Data Store (CDS) API is not configured. "
        "Please configure CDS_API_URL and CDS_API_KEY in your environment."
    )


def build_philippines_regional_request(*, year, month):
    return {
        "originating_centre": DEFAULT_ORIGINATING_CENTRE,
        "system": DEFAULT_SYSTEM,
        "variable": list(CDS_VARIABLES),
        "product_type": "monthly_mean",
        "year": str(int(year)),
        "month": str(int(month)).zfill(2),
        "leadtime_month": list(LEAD_MONTHS),
        "area": list(PH_REGIONAL_BOUNDS),
        "data_format": "netcdf",
    }


# ============================================================================
# DYNAMIC REGIONAL NETCDF EXTRACTION & VALIDATION
# ============================================================================

def _find_coord_name(data_array, candidates):
    for name in candidates:
        if name in data_array.dims or name in data_array.coords:
            return name
    lower_map = {str(n).lower(): n for n in list(data_array.dims) + list(data_array.coords)}
    for name in candidates:
        if name.lower() in lower_map:
            return lower_map[name.lower()]
    return None


def _reduce_ensemble_spatial(data_array, lat_dim, lon_dim):
    """Average over ensemble/non-spatial dims while preserving (lat_dim, lon_dim)."""
    reduce_dims = [d for d in data_array.dims if d not in (lat_dim, lon_dim)]
    if reduce_dims:
        data_array = data_array.mean(dim=reduce_dims, skipna=True)
    return data_array.transpose(lat_dim, lon_dim)


def extract_regional_grid_from_dataset(
    dataset,
    *,
    initialization_year,
    initialization_month,
):
    """
    Dynamically inspect and extract the Philippines regional NetCDF dataset.
    Does NOT hardcode grid cell counts; inspects actual returned latitude/longitude
    coordinates, verifies all 6 lead months, required variables, and units.
    """
    temperature = _find_variable(dataset, TEMPERATURE_VARIABLE_NAMES)
    precipitation = _find_variable(dataset, PRECIPITATION_VARIABLE_NAMES)
    wind = _find_variable(dataset, WIND_VARIABLE_NAMES)

    if temperature is None or precipitation is None:
        raise ClimateServiceError(
            "Regional climate dataset is missing required temperature or precipitation variables. "
            f"Available variables: {list(dataset.data_vars.keys())}"
        )

    lat_dim = _find_coord_name(precipitation, ("latitude", "lat"))
    lon_dim = _find_coord_name(precipitation, ("longitude", "lon"))
    if not lat_dim or not lon_dim:
        raise ClimateServiceError(
            f"Regional climate dataset missing latitude/longitude dimensions: {precipitation.dims}"
        )

    latitudes = [round(float(v), 4) for v in np.asarray(dataset[lat_dim].values).reshape(-1)]
    longitudes = [round(float(v), 4) for v in np.asarray(dataset[lon_dim].values).reshape(-1)]
    if not latitudes or not longitudes:
        raise ClimateServiceError("Regional climate dataset returned empty coordinate arrays.")

    precip_var_name = getattr(precipitation, "name", None)
    precip_units = precipitation.attrs.get("units") if hasattr(precipitation, "attrs") else None
    temp_units = temperature.attrs.get("units") if hasattr(temperature, "attrs") else None
    wind_units = wind.attrs.get("units") if (wind is not None and hasattr(wind, "attrs")) else None

    months_meta = []
    # Store compact per-month 2D grids [lat_idx][lon_idx]
    monthly_grids = []
    valid_cell_mask = np.zeros((len(latitudes), len(longitudes)), dtype=bool)

    for index in range(6):
        forecast_year, forecast_month = _add_months(
            initialization_year, initialization_month, index
        )
        months_meta.append(
            {
                "lead_month": index + 1,
                "year": forecast_year,
                "month_number": forecast_month,
                "month": _month_label(forecast_year, forecast_month),
            }
        )

        temp_2d = np.asarray(
            _reduce_ensemble_spatial(_select_lead_month(temperature, index), lat_dim, lon_dim).values,
            dtype=np.float64,
        )
        precip_2d = np.asarray(
            _reduce_ensemble_spatial(_select_lead_month(precipitation, index), lat_dim, lon_dim).values,
            dtype=np.float64,
        )
        wind_2d = (
            np.asarray(
                _reduce_ensemble_spatial(_select_lead_month(wind, index), lat_dim, lon_dim).values,
                dtype=np.float64,
            )
            if wind is not None
            else None
        )

        if temp_2d.shape != (len(latitudes), len(longitudes)) or precip_2d.shape != (len(latitudes), len(longitudes)):
            raise ClimateServiceError(
                f"Grid shape mismatch at lead month {index + 1}: temp={temp_2d.shape}, precip={precip_2d.shape}"
            )

        temp_grid = []
        precip_grid = []
        wind_grid = []

        for r in range(len(latitudes)):
            t_row = []
            p_row = []
            w_row = []
            for c in range(len(longitudes)):
                t_val = _round_or_none(_temperature_to_celsius(temp_2d[r, c]), 1)
                p_val = _round_or_none(
                    _precipitation_to_mm(
                        precip_2d[r, c],
                        variable_name=precip_var_name,
                        units=precip_units,
                        forecast_year=forecast_year,
                        forecast_month=forecast_month,
                    ),
                    1,
                )
                w_val = (
                    _round_or_none(_wind_to_kmh(wind_2d[r, c]), 1)
                    if wind_2d is not None
                    else None
                )
                if t_val is not None and p_val is not None:
                    valid_cell_mask[r, c] = True
                t_row.append(t_val)
                p_row.append(p_val)
                w_row.append(w_val)
            temp_grid.append(t_row)
            precip_grid.append(p_row)
            wind_grid.append(w_row)

        monthly_grids.append(
            {
                "lead_month": index + 1,
                "temperature_c": temp_grid,
                "precipitation_mm": precip_grid,
                "wind_kmh": wind_grid,
            }
        )

    valid_cell_count = int(valid_cell_mask.sum())
    if valid_cell_count == 0:
        raise ClimateServiceError("Regional climate dataset validation failed: zero valid grid cells.")

    grid_payload = {
        "schema_version": DATASET_SCHEMA_VERSION,
        "latitudes": latitudes,
        "longitudes": longitudes,
        "months_meta": months_meta,
        "monthly_grids": monthly_grids,
    }
    validation_summary = {
        "lead_months": len(months_meta),
        "grid_shape": [len(latitudes), len(longitudes)],
        "total_cells": len(latitudes) * len(longitudes),
        "valid_cell_count": valid_cell_count,
        "precip_variable": precip_var_name,
        "precip_units": precip_units,
        "temp_units": temp_units,
        "wind_units": wind_units,
        "lat_range": [min(latitudes), max(latitudes)],
        "lon_range": [min(longitudes), max(longitudes)],
    }
    return grid_payload, validation_summary


# ============================================================================
# FAST LOCATION SLICING FROM SHARED REGIONAL DATASET
# ============================================================================

def slice_location_forecast_from_regional_grid(
    dataset_record,
    *,
    location,
    latitude,
    longitude,
):
    """
    Extract a 6-month forecast for any Philippine (latitude, longitude) from the
    shared regional dataset by selecting the nearest valid ECMWF grid cell.
    """
    payload = dataset_record.get("grid_payload_json")
    if isinstance(payload, str):
        payload = json.loads(payload)
    if not isinstance(payload, dict):
        raise ClimateServiceError("Regional dataset payload is missing or corrupted.")

    latitudes = payload.get("latitudes") or []
    longitudes = payload.get("longitudes") or []
    months_meta = payload.get("months_meta") or []
    monthly_grids = payload.get("monthly_grids") or []

    if not latitudes or not longitudes or len(months_meta) != 6 or len(monthly_grids) != 6:
        raise ClimateServiceError("Regional dataset payload is incomplete.")

    target_lat = float(latitude)
    target_lon = float(longitude)

    # Find nearest valid cell (handling any coastal/masked NaN cells cleanly)
    best_dist = float("inf")
    best_rc = None
    for r, glat in enumerate(latitudes):
        for c, glon in enumerate(longitudes):
            # Require at least one valid month in this cell
            if monthly_grids[0]["temperature_c"][r][c] is None and monthly_grids[0]["precipitation_mm"][r][c] is None:
                continue
            dist = (glat - target_lat) ** 2 + (glon - target_lon) ** 2
            if dist < best_dist:
                best_dist = dist
                best_rc = (r, c)

    if best_rc is None:
        raise ClimateServiceError("No valid grid cell found in regional climate dataset.")

    r_idx, c_idx = best_rc
    matched_lat = latitudes[r_idx]
    matched_lon = longitudes[c_idx]

    months = []
    for idx in range(6):
        meta = months_meta[idx]
        grid = monthly_grids[idx]
        months.append(
            {
                "lead_month": meta["lead_month"],
                "year": meta["year"],
                "month_number": meta["month_number"],
                "month": meta["month"],
                "average_temperature_c": grid["temperature_c"][r_idx][c_idx],
                "total_precipitation_mm": grid["precipitation_mm"][r_idx][c_idx],
                "average_wind_speed_kmh": grid["wind_kmh"][r_idx][c_idx],
            }
        )

    summary = _calculate_summary(months)
    init_month = dataset_record["initialization_month"]
    if isinstance(init_month, str):
        init_month = date.fromisoformat(init_month)

    first_month = months[0]["month"] if months else None
    last_month = months[-1]["month"] if months else None

    return {
        "location": {
            "country": location.get("country") or "Philippines",
            "country_code": location.get("country_code") or "PH",
            "province": location.get("province") or "",
            "province_code": location.get("province_code") or "",
            "city": location.get("city") or "",
            "city_code": location.get("city_code") or "",
            "display_name": location.get("display_name") or location.get("location_label") or "Philippines",
            "latitude": round(target_lat, 6),
            "longitude": round(target_lon, 6),
        },
        "source": "Copernicus Climate Data Store",
        "dataset": dataset_record.get("source_dataset") or CDS_DATASET,
        "dataset_id": dataset_record.get("dataset_id"),
        "dataset_status": dataset_record.get("status"),
        "forecast_area": {
            "north": round(matched_lat + 0.5, 4),
            "west": round(matched_lon - 0.5, 4),
            "south": round(matched_lat - 0.5, 4),
            "east": round(matched_lon + 0.5, 4),
            "grid_point": {"latitude": matched_lat, "longitude": matched_lon},
        },
        "initialization": {
            "year": init_month.year,
            "month": init_month.month,
            "date": init_month.isoformat(),
            "month_label": _month_label(init_month.year, init_month.month),
        },
        "forecast_period": {
            "from": first_month,
            "to": last_month,
        },
        "forecast_period_label": (
            f"{first_month} - {last_month}" if first_month and last_month else None
        ),
        "available_ranges": [1, 3, 6],
        "summary": summary,
        "months": months,
        "generated_at": (
            dataset_record["promoted_at"].isoformat()
            if isinstance(dataset_record.get("promoted_at"), datetime)
            else str(dataset_record.get("promoted_at") or timezone.now().isoformat())
        ),
    }


# ============================================================================
# DATABASE QUERIES FOR CURRENT / BACKUP & ACTIVE JOBS
# ============================================================================

def get_active_regional_dataset(*, touch_access=True):
    """
    Return the active validated Philippines regional dataset:
    prefers CURRENT; falls back to BACKUP only if CURRENT does not exist.
    Returns None if lifecycle tables are unavailable or no validated dataset exists yet.
    """
    if not _tables_available():
        return None

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                dataset_id, region_code, source_dataset, originating_centre, system_version,
                initialization_month, coverage_start_month, coverage_end_month,
                status, schema_version, is_validated, grid_bounds_json, grid_payload_json,
                validation_summary_json, promoted_at, last_accessed_at
            FROM climate_regional_datasets
            WHERE region_code = %s
              AND source_dataset = %s
              AND status IN ('CURRENT', 'BACKUP')
              AND is_validated = 1
            ORDER BY FIELD(status, 'CURRENT', 'BACKUP'), initialization_month DESC
            LIMIT 1
            """,
            [PH_REGION_CODE, CDS_DATASET],
        )
        row = cursor.fetchone()
        if not row:
            return None
        cols = [c[0] for c in cursor.description]
        record = dict(zip(cols, row))

    if touch_access:
        try:
            with connection.cursor() as cursor:
                cursor.execute(
                    "UPDATE climate_regional_datasets SET last_accessed_at = NOW() WHERE dataset_id = %s",
                    [record["dataset_id"]],
                )
        except Exception:
            logger.debug("Unable to touch last_accessed_at for dataset_id=%s", record["dataset_id"])

    return record


def get_lifecycle_status_snapshot():
    """Return lightweight status summary of CURRENT, BACKUP, and active PROCESSING jobs."""
    if not _tables_available():
        return {"tables_ready": False, "current": None, "backup": None, "processing_job": None}

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT dataset_id, initialization_month, coverage_start_month, coverage_end_month,
                   status, promoted_at
            FROM climate_regional_datasets
            WHERE region_code = %s AND source_dataset = %s AND status IN ('CURRENT', 'BACKUP')
            """,
            [PH_REGION_CODE, CDS_DATASET],
        )
        cols = [c[0] for c in cursor.description]
        datasets = [dict(zip(cols, r)) for r in cursor.fetchall()]

        cursor.execute(
            """
            SELECT job_id, dataset_id, initialization_month, status, submission_state,
                   cds_request_id, cds_remote_status, started_at, last_polled_at
            FROM climate_cds_jobs
            WHERE region_code = %s AND source_dataset = %s AND status = 'PROCESSING'
            ORDER BY started_at DESC
            LIMIT 1
            """,
            [PH_REGION_CODE, CDS_DATASET],
        )
        jrow = cursor.fetchone()
        jcols = [c[0] for c in cursor.description] if cursor.description else []
        processing_job = dict(zip(jcols, jrow)) if jrow else None

    current = next((d for d in datasets if d["status"] == "CURRENT"), None)
    backup = next((d for d in datasets if d["status"] == "BACKUP"), None)
    return {
        "tables_ready": True,
        "current": current,
        "backup": backup,
        "processing_job": processing_job,
    }


# ============================================================================
# TRANSACTION-SAFE PROMOTION (CURRENT -> BACKUP -> DELETE_ELIGIBLE)
# ============================================================================

def promote_validated_dataset(
    *,
    dataset_id,
    grid_payload,
    validation_summary,
):
    """
    Atomically validate and promote a regional dataset inside a single transaction
    with deterministic row-lock ordering (ORDER BY dataset_id ASC FOR UPDATE).
    Enforces:
      - Only promotes to CURRENT if initialization_month > existing CURRENT (or none exists).
      - Former CURRENT -> BACKUP; former BACKUP -> DELETE_ELIGIBLE (+24h grace).
      - Guaranteed by DB unique constraints uq_climate_single_current / uq_climate_single_backup.
    """
    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT dataset_id, initialization_month, status, is_validated
                FROM climate_regional_datasets
                WHERE region_code = %s AND source_dataset = %s
                ORDER BY dataset_id ASC
                FOR UPDATE
                """,
                [PH_REGION_CODE, CDS_DATASET],
            )
            cols = [c[0] for c in cursor.description]
            rows = [dict(zip(cols, r)) for r in cursor.fetchall()]

            target = next((r for r in rows if r["dataset_id"] == dataset_id), None)
            if not target:
                raise ClimateServiceError(f"Target dataset_id={dataset_id} not found for promotion.")

            current_row = next((r for r in rows if r["status"] == "CURRENT"), None)
            backup_row = next((r for r in rows if r["status"] == "BACKUP"), None)

            payload_str = json.dumps(grid_payload)
            summary_str = json.dumps(validation_summary)

            # Determine if target is strictly newer than existing CURRENT
            should_become_current = (
                current_row is None
                or target["initialization_month"] > current_row["initialization_month"]
                or current_row["dataset_id"] == dataset_id
            )

            if should_become_current:
                # Step 1: Demote old BACKUP -> DELETE_ELIGIBLE (frees backup_flag)
                if backup_row and backup_row["dataset_id"] != dataset_id:
                    cursor.execute(
                        """
                        UPDATE climate_regional_datasets
                        SET status = 'DELETE_ELIGIBLE',
                            delete_eligible_at = NOW() + INTERVAL %s HOUR
                        WHERE dataset_id = %s AND status = 'BACKUP'
                        """,
                        [VERIFIED_DELETE_GRACE_HOURS, backup_row["dataset_id"]],
                    )

                # Step 2: Demote old CURRENT -> BACKUP (frees current_flag, acquires backup_flag)
                if current_row and current_row["dataset_id"] != dataset_id:
                    cursor.execute(
                        """
                        UPDATE climate_regional_datasets
                        SET status = 'BACKUP'
                        WHERE dataset_id = %s AND status = 'CURRENT'
                        """,
                        [current_row["dataset_id"]],
                    )

                # Step 3: Promote target -> CURRENT
                cursor.execute(
                    """
                    UPDATE climate_regional_datasets
                    SET status = 'CURRENT',
                        is_validated = 1,
                        schema_version = %s,
                        grid_payload_json = %s,
                        validation_summary_json = %s,
                        last_error_code = NULL,
                        last_error_message = NULL,
                        retry_after_at = NULL,
                        promoted_at = NOW(),
                        delete_eligible_at = NULL
                    WHERE dataset_id = %s
                    """,
                    [DATASET_SCHEMA_VERSION, payload_str, summary_str, dataset_id],
                )
                return "CURRENT"

            # Target is older than CURRENT: promote to BACKUP only if newer than existing BACKUP
            if backup_row is None or target["initialization_month"] > backup_row["initialization_month"]:
                if backup_row and backup_row["dataset_id"] != dataset_id:
                    cursor.execute(
                        """
                        UPDATE climate_regional_datasets
                        SET status = 'DELETE_ELIGIBLE',
                            delete_eligible_at = NOW() + INTERVAL %s HOUR
                        WHERE dataset_id = %s AND status = 'BACKUP'
                        """,
                        [VERIFIED_DELETE_GRACE_HOURS, backup_row["dataset_id"]],
                    )
                cursor.execute(
                    """
                    UPDATE climate_regional_datasets
                    SET status = 'BACKUP',
                        is_validated = 1,
                        schema_version = %s,
                        grid_payload_json = %s,
                        validation_summary_json = %s,
                        last_error_code = NULL,
                        last_error_message = NULL,
                        retry_after_at = NULL,
                        promoted_at = NOW(),
                        delete_eligible_at = NULL
                    WHERE dataset_id = %s
                    """,
                    [DATASET_SCHEMA_VERSION, payload_str, summary_str, dataset_id],
                )
                return "BACKUP"

            # Older than both CURRENT and BACKUP -> store validated as DELETE_ELIGIBLE
            cursor.execute(
                """
                UPDATE climate_regional_datasets
                SET status = 'DELETE_ELIGIBLE',
                    is_validated = 1,
                    schema_version = %s,
                    grid_payload_json = %s,
                    validation_summary_json = %s,
                    delete_eligible_at = NOW() + INTERVAL %s HOUR
                WHERE dataset_id = %s
                """,
                [DATASET_SCHEMA_VERSION, payload_str, summary_str, VERIFIED_DELETE_GRACE_HOURS, dataset_id],
            )
            return "DELETE_ELIGIBLE"


# ============================================================================
# CONCURRENCY-SAFE RESERVATION & SUBMISSION_UNCERTAIN RECONCILIATION
# ============================================================================

def reserve_or_get_processing_job(
    *,
    init_year,
    init_month,
    trigger_source="scheduler",
    worker=None,
):
    """
    Concurrency-safe reservation for (PH_NATIONAL, CDS_DATASET, init_month):
      - Uses INSERT IGNORE + SELECT ... FOR UPDATE (zero gap-lock deadlocks).
      - Handles FAILED -> PROCESSING in-place retry when retry_after_at has passed.
      - Relies on DB UNIQUE KEY uq_cds_jobs_single_active to guarantee at most ONE
        PROCESSING job across all workers, crashes, and Render restarts.
    Returns (action, job_dict) where action in:
      'ALREADY_VERIFIED', 'COOLDOWN_ACTIVE', 'LEASE_HELD_BY_OTHER', 'ACQUIRED_FOR_SUBMIT',
      'ACQUIRED_FOR_POLL', 'ACQUIRED_FOR_RECONCILE'.
    """
    init_date = _month_start(init_year, init_month)
    cov_start, cov_end = _coverage_bounds(init_year, init_month)
    owner = worker or _worker_id()

    with transaction.atomic():
        with connection.cursor() as cursor:
            # 1. Ensure dataset row exists without gap-lock deadlock
            cursor.execute(
                """
                INSERT IGNORE INTO climate_regional_datasets
                    (region_code, source_dataset, originating_centre, system_version,
                     initialization_month, coverage_start_month, coverage_end_month,
                     status, schema_version, is_validated, grid_bounds_json)
                VALUES (%s, %s, %s, %s, %s, %s, %s, 'PROCESSING', %s, 0, %s)
                """,
                [
                    PH_REGION_CODE,
                    CDS_DATASET,
                    DEFAULT_ORIGINATING_CENTRE,
                    DEFAULT_SYSTEM,
                    init_date,
                    cov_start,
                    cov_end,
                    DATASET_SCHEMA_VERSION,
                    json.dumps(PH_REGIONAL_BOUNDS),
                ],
            )

            # 2. Exclusively lock the dataset row
            cursor.execute(
                """
                SELECT dataset_id, status, is_validated, retry_after_at, attempt_count
                FROM climate_regional_datasets
                WHERE region_code = %s AND source_dataset = %s AND initialization_month = %s
                FOR UPDATE
                """,
                [PH_REGION_CODE, CDS_DATASET, init_date],
            )
            drow = cursor.fetchone()
            dataset_id, d_status, is_validated, retry_after_at, d_attempts = drow

            if d_status in ("CURRENT", "BACKUP") and is_validated:
                return "ALREADY_VERIFIED", {"dataset_id": dataset_id, "status": d_status}

            if d_status == "FAILED":
                now_naive = timezone.now().replace(tzinfo=None)
                if retry_after_at is not None and retry_after_at > now_naive:
                    return "COOLDOWN_ACTIVE", {
                        "dataset_id": dataset_id,
                        "retry_after_at": retry_after_at,
                    }
                # Retry FAILED -> PROCESSING in-place
                cursor.execute(
                    """
                    UPDATE climate_regional_datasets
                    SET status = 'PROCESSING',
                        attempt_count = attempt_count + 1,
                        retry_after_at = NULL
                    WHERE dataset_id = %s AND status = 'FAILED'
                    """,
                    [dataset_id],
                )

            # 3. Check for existing active PROCESSING job
            cursor.execute(
                """
                SELECT job_id, dataset_id, initialization_month, status, submission_state,
                       submit_attempted_at, reconcile_attempts, cds_request_id, cds_remote_status,
                       lease_owner, lease_expires_at, temp_file_path
                FROM climate_cds_jobs
                WHERE region_code = %s AND source_dataset = %s
                  AND initialization_month = %s AND status = 'PROCESSING'
                FOR UPDATE
                """,
                [PH_REGION_CODE, CDS_DATASET, init_date],
            )
            jrow = cursor.fetchone()
            if jrow:
                jcols = [c[0] for c in cursor.description]
                job = dict(zip(jcols, jrow))
                now_naive = timezone.now().replace(tzinfo=None)
                if job["lease_expires_at"] and job["lease_expires_at"] > now_naive and job["lease_owner"] != owner:
                    return "LEASE_HELD_BY_OTHER", job

                # Acquire lease on existing job
                new_sub_state = job["submission_state"]
                if job["cds_request_id"]:
                    action = "ACQUIRED_FOR_POLL"
                elif job["submission_state"] in ("SUBMITTING", "SUBMISSION_UNCERTAIN"):
                    # Crash window detected: NEVER blindly resubmit!
                    new_sub_state = "SUBMISSION_UNCERTAIN"
                    action = "ACQUIRED_FOR_RECONCILE"
                else:
                    action = "ACQUIRED_FOR_SUBMIT"

                cursor.execute(
                    """
                    UPDATE climate_cds_jobs
                    SET lease_owner = %s,
                        lease_expires_at = NOW() + INTERVAL %s SECOND,
                        submission_state = %s
                    WHERE job_id = %s AND status = 'PROCESSING'
                    """,
                    [owner, JOB_LEASE_SECONDS, new_sub_state, job["job_id"]],
                )
                job["lease_owner"] = owner
                job["submission_state"] = new_sub_state
                return action, job

            # 4. Create new PROCESSING job (protected by uq_cds_jobs_single_active)
            try:
                cursor.execute(
                    """
                    INSERT INTO climate_cds_jobs
                        (dataset_id, region_code, source_dataset, initialization_month,
                         status, submission_state, lease_owner, lease_expires_at,
                         trigger_source, attempt_count)
                    VALUES (%s, %s, %s, %s, 'PROCESSING', 'PENDING_SUBMIT', %s,
                            NOW() + INTERVAL %s SECOND, %s, %s)
                    """,
                    [
                        dataset_id,
                        PH_REGION_CODE,
                        CDS_DATASET,
                        init_date,
                        owner,
                        JOB_LEASE_SECONDS,
                        trigger_source,
                        int(d_attempts or 1),
                    ],
                )
                job_id = cursor.lastrowid
            except IntegrityError:
                return "LEASE_HELD_BY_OTHER", {"dataset_id": dataset_id}

            return "ACQUIRED_FOR_SUBMIT", {
                "job_id": job_id,
                "dataset_id": dataset_id,
                "initialization_month": init_date,
                "status": "PROCESSING",
                "submission_state": "PENDING_SUBMIT",
                "cds_request_id": None,
                "lease_owner": owner,
                "reconcile_attempts": 0,
            }


def _mark_job_failed(
    *,
    job_id,
    dataset_id,
    error_code,
    error_message,
    retry_hours=None,
    retry_minutes=None,
):
    retry_delta = (
        timedelta(hours=retry_hours)
        if retry_hours is not None
        else timedelta(minutes=retry_minutes or TRANSIENT_RETRY_MINUTES)
    )
    retry_after = (timezone.now() + retry_delta).replace(tzinfo=None)
    safe_msg = str(error_message or "")[:990]

    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute(
                """
                UPDATE climate_cds_jobs
                SET status = 'FAILED',
                    submission_state = 'FAILED',
                    error_code = %s,
                    error_message = %s,
                    completed_at = NOW(),
                    lease_expires_at = NULL
                WHERE job_id = %s AND status = 'PROCESSING'
                """,
                [error_code, safe_msg, job_id],
            )
            cursor.execute(
                """
                UPDATE climate_regional_datasets
                SET status = 'FAILED',
                    last_error_code = %s,
                    last_error_message = %s,
                    retry_after_at = %s
                WHERE dataset_id = %s AND status = 'PROCESSING' AND is_validated = 0
                """,
                [error_code, safe_msg, retry_after, dataset_id],
            )


def _match_remote_job(remote_job, *, init_year, init_month, submit_attempted_at):
    """Check whether an ECMWF remote job matches our regional monthly request."""
    collection = getattr(remote_job, "collection_id", None)
    if collection and str(collection) != CDS_DATASET:
        return False

    req = getattr(remote_job, "request", None) or {}
    if isinstance(req, dict):
        ry = req.get("year")
        rm = req.get("month")
        if isinstance(ry, list):
            ry = ry[0] if ry else None
        if isinstance(rm, list):
            rm = rm[0] if rm else None
        if str(ry or "") != str(int(init_year)):
            return False
        if str(rm or "").zfill(2) != str(int(init_month)).zfill(2):
            return False
        req_area = req.get("area")
        if isinstance(req_area, list) and len(req_area) == 4:
            if any(abs(float(a) - float(b)) > 0.25 for a, b in zip(req_area, PH_REGIONAL_BOUNDS)):
                return False

    created_at = getattr(remote_job, "created_at", None)
    if submit_attempted_at and created_at:
        if isinstance(created_at, str):
            try:
                created_at = datetime.fromisoformat(created_at.replace("Z", "+00:00"))
            except ValueError:
                created_at = None
        if isinstance(created_at, datetime):
            c_naive = created_at.replace(tzinfo=None)
            s_naive = submit_attempted_at.replace(tzinfo=None) if submit_attempted_at.tzinfo else submit_attempted_at
            if c_naive < s_naive - timedelta(minutes=10):
                return False

    return True


def reconcile_uncertain_submission(job, client=None):
    """
    Safely reconcile a SUBMISSION_UNCERTAIN job via ecmwf.datastores.Client.get_jobs().
    Never assumes absence on the first check means it wasn't submitted:
    requires both >= RECONCILE_MIN_ATTEMPTS successful API checks AND >= RECONCILE_GRACE_MINUTES
    elapsed since submit_attempted_at before marking FAILED.
    """
    init_date = job["initialization_month"]
    if isinstance(init_date, str):
        init_date = date.fromisoformat(init_date)

    cds_client = client or _create_datastores_client()
    try:
        jobs_iter = cds_client.get_jobs(
            limit=50,
            sortby="-created",
            status=["accepted", "running", "successful"],
        )
        remote_jobs = list(jobs_iter) if jobs_iter is not None else []
    except Exception as exc:
        logger.warning(
            "Reconciliation get_jobs() failed for job_id=%s: %s (keeping SUBMISSION_UNCERTAIN).",
            job["job_id"],
            exc,
        )
        with connection.cursor() as cursor:
            cursor.execute(
                """
                UPDATE climate_cds_jobs
                SET last_polled_at = NOW(),
                    lease_expires_at = NULL
                WHERE job_id = %s AND status = 'PROCESSING'
                """,
                [job["job_id"]],
            )
        return {"state": "SUBMISSION_UNCERTAIN", "reconciled": False, "error": str(exc)}

    for rjob in remote_jobs:
        if _match_remote_job(
            rjob,
            init_year=init_date.year,
            init_month=init_date.month,
            submit_attempted_at=job.get("submit_attempted_at"),
        ):
            found_id = getattr(rjob, "request_id", None)
            if found_id:
                with connection.cursor() as cursor:
                    cursor.execute(
                        """
                        UPDATE climate_cds_jobs
                        SET cds_request_id = %s,
                            cds_remote_status = %s,
                            submission_state = 'SUBMITTED',
                            last_polled_at = NOW(),
                            lease_expires_at = NULL
                        WHERE job_id = %s AND status = 'PROCESSING'
                        """,
                        [str(found_id), str(getattr(rjob, "status", "accepted")), job["job_id"]],
                    )
                logger.info(
                    "Reconciled SUBMISSION_UNCERTAIN job_id=%s -> attached cds_request_id=%s.",
                    job["job_id"],
                    found_id,
                )
                return {"state": "SUBMITTED", "reconciled": True, "cds_request_id": str(found_id)}

    # Not found in this check: increment reconcile_attempts; only fail after min attempts + grace window
    attempts = int(job.get("reconcile_attempts") or 0) + 1
    submit_at = job.get("submit_attempted_at")
    now_naive = timezone.now().replace(tzinfo=None)
    elapsed_ok = bool(
        submit_at is None
        or (now_naive - submit_at.replace(tzinfo=None)) >= timedelta(minutes=RECONCILE_GRACE_MINUTES)
    )

    if attempts >= RECONCILE_MIN_ATTEMPTS and elapsed_ok:
        _mark_job_failed(
            job_id=job["job_id"],
            dataset_id=job["dataset_id"],
            error_code="SUBMIT_CRASH_UNCONFIRMED",
            error_message=(
                f"Remote CDS job not found after {attempts} reconciliation checks "
                f"and {RECONCILE_GRACE_MINUTES}m grace window."
            ),
            retry_minutes=TRANSIENT_RETRY_MINUTES,
        )
        return {"state": "FAILED", "reconciled": False, "attempts": attempts}

    with connection.cursor() as cursor:
        cursor.execute(
            """
            UPDATE climate_cds_jobs
            SET reconcile_attempts = %s,
                last_polled_at = NOW(),
                lease_expires_at = NULL
            WHERE job_id = %s AND status = 'PROCESSING'
            """,
            [attempts, job["job_id"]],
        )
    return {"state": "SUBMISSION_UNCERTAIN", "reconciled": False, "attempts": attempts}


# ============================================================================
# SHORT-LIVED ASYNC SUBMIT & POLL EXECUTORS
# ============================================================================

def execute_job_submit(job, client=None):
    """Submit the Philippines regional request asynchronously (non-blocking)."""
    init_date = job["initialization_month"]
    if isinstance(init_date, str):
        init_date = date.fromisoformat(init_date)

    # Mark SUBMITTING BEFORE remote call (closes crash window)
    with connection.cursor() as cursor:
        cursor.execute(
            """
            UPDATE climate_cds_jobs
            SET submission_state = 'SUBMITTING',
                submit_attempted_at = NOW(),
                lease_expires_at = NOW() + INTERVAL %s SECOND
            WHERE job_id = %s AND status = 'PROCESSING'
            """,
            [JOB_LEASE_SECONDS, job["job_id"]],
        )

    cds_client = client or _create_datastores_client()
    payload = build_philippines_regional_request(year=init_date.year, month=init_date.month)

    try:
        remote = cds_client.submit(CDS_DATASET, payload)
        request_id = str(getattr(remote, "request_id", "") or "").strip()
        remote_status = str(getattr(remote, "status", "accepted") or "accepted")
        if not request_id:
            raise ClimateServiceError("Copernicus CDS submit() returned empty request_id.")
    except Exception as exc:
        if _is_initialization_date_unavailable(exc):
            _mark_job_failed(
                job_id=job["job_id"],
                dataset_id=job["dataset_id"],
                error_code="INIT_MONTH_UNAVAILABLE",
                error_message=str(exc),
                retry_hours=UNAVAILABLE_RETRY_HOURS,
            )
            return {"state": "FAILED", "error_code": "INIT_MONTH_UNAVAILABLE"}
        if _is_queue_limit_exceeded(exc):
            _mark_job_failed(
                job_id=job["job_id"],
                dataset_id=job["dataset_id"],
                error_code="CDS_QUEUE_LIMIT_REACHED",
                error_message=str(exc),
                retry_minutes=15,
            )
            return {"state": "FAILED", "error_code": "CDS_QUEUE_LIMIT_REACHED"}
        _mark_job_failed(
            job_id=job["job_id"],
            dataset_id=job["dataset_id"],
            error_code="CDS_SUBMIT_ERROR",
            error_message=str(exc),
            retry_minutes=TRANSIENT_RETRY_MINUTES,
        )
        return {"state": "FAILED", "error_code": "CDS_SUBMIT_ERROR"}

    # Persist cds_request_id immediately
    with connection.cursor() as cursor:
        cursor.execute(
            """
            UPDATE climate_cds_jobs
            SET cds_request_id = %s,
                cds_remote_status = %s,
                submission_state = 'SUBMITTED',
                last_polled_at = NOW(),
                lease_expires_at = NULL
            WHERE job_id = %s AND status = 'PROCESSING'
            """,
            [request_id, remote_status, job["job_id"]],
        )

    return {"state": "SUBMITTED", "cds_request_id": request_id, "remote_status": remote_status}


def execute_job_poll_and_finalize(job, client=None):
    """
    Poll an existing submitted Copernicus CDS job by cds_request_id.
    If results_ready, download to temp dir, validate NetCDF, promote atomically,
    delete temp dir, and mark job COMPLETED.
    """
    request_id = job.get("cds_request_id")
    if not request_id:
        return reconcile_uncertain_submission(job, client=client)

    init_date = job["initialization_month"]
    if isinstance(init_date, str):
        init_date = date.fromisoformat(init_date)

    cds_client = client or _create_datastores_client()
    try:
        remote = cds_client.get_remote(request_id)
        if hasattr(remote, "update"):
            remote.update()
        remote_status = str(getattr(remote, "status", "") or "").lower()
        results_ready = bool(getattr(remote, "results_ready", False))
    except Exception as exc:
        logger.warning("Failed to poll CDS request_id=%s: %s", request_id, exc)
        with connection.cursor() as cursor:
            cursor.execute(
                """
                UPDATE climate_cds_jobs
                SET last_polled_at = NOW(),
                    lease_expires_at = NULL
                WHERE job_id = %s AND status = 'PROCESSING'
                """,
                [job["job_id"]],
            )
        return {"state": "PROCESSING", "remote_status": "poll_error", "error": str(exc)}

    if remote_status in ("failed", "rejected", "deleted", "dismissed"):
        _mark_job_failed(
            job_id=job["job_id"],
            dataset_id=job["dataset_id"],
            error_code="CDS_REMOTE_FAILED",
            error_message=f"Copernicus CDS job {request_id} ended with status '{remote_status}'.",
            retry_minutes=TRANSIENT_RETRY_MINUTES,
        )
        return {"state": "FAILED", "remote_status": remote_status}

    if not results_ready and remote_status != "successful":
        with connection.cursor() as cursor:
            cursor.execute(
                """
                UPDATE climate_cds_jobs
                SET cds_remote_status = %s,
                    last_polled_at = NOW(),
                    lease_expires_at = NULL
                WHERE job_id = %s AND status = 'PROCESSING'
                """,
                [remote_status or "accepted", job["job_id"]],
            )
        return {"state": "PROCESSING", "remote_status": remote_status or "accepted"}

    # Results are ready -> download, validate, promote, and clean temp file immediately
    temp_dir = tempfile.mkdtemp(prefix="grainrise_climate_ph_")
    target_path = os.path.join(temp_dir, "ph_regional.nc")
    dataset = None

    with connection.cursor() as cursor:
        cursor.execute(
            "UPDATE climate_cds_jobs SET temp_file_path = %s WHERE job_id = %s",
            [temp_dir, job["job_id"]],
        )

    try:
        remote.download(target_path)
        dataset = xr.open_dataset(target_path, decode_times=True, cache=False)
        grid_payload, validation_summary = extract_regional_grid_from_dataset(
            dataset,
            initialization_year=init_date.year,
            initialization_month=init_date.month,
        )
        new_status = promote_validated_dataset(
            dataset_id=job["dataset_id"],
            grid_payload=grid_payload,
            validation_summary=validation_summary,
        )

        with connection.cursor() as cursor:
            cursor.execute(
                """
                UPDATE climate_cds_jobs
                SET status = 'COMPLETED',
                    cds_remote_status = 'successful',
                    temp_file_path = NULL,
                    completed_at = NOW(),
                    last_polled_at = NOW(),
                    lease_expires_at = NULL
                WHERE job_id = %s
                """,
                [job["job_id"]],
            )

        try:
            if hasattr(remote, "delete"):
                remote.delete()
        except Exception:
            pass

        return {
            "state": "COMPLETED",
            "promoted_status": new_status,
            "initialization_month": init_date.isoformat(),
            "validation_summary": validation_summary,
        }

    except Exception as exc:
        logger.exception("Regional NetCDF download/validation failed for job_id=%s", job["job_id"])
        _mark_job_failed(
            job_id=job["job_id"],
            dataset_id=job["dataset_id"],
            error_code="VALIDATION_FAILED",
            error_message=str(exc),
            retry_minutes=TRANSIENT_RETRY_MINUTES,
        )
        return {"state": "FAILED", "error": str(exc)}

    finally:
        if dataset is not None:
            try:
                dataset.close()
            except Exception:
                pass
        shutil.rmtree(temp_dir, ignore_errors=True)


# ============================================================================
# AUTOMATIC CLEANUP (APPROVED RETENTION RULES)
# ============================================================================

def cleanup_climate_lifecycle():
    """
    Concurrency-safe automatic cleanup enforcing approved retention rules:
      - Verified DELETE_ELIGIBLE datasets: 24h grace + 15m idle-read guard + no active PROCESSING job
        (NEVER deletes CURRENT, BACKUP, or PROCESSING).
      - Failed CDS job logs: 14 days retention -> DELETE_ELIGIBLE -> delete.
      - Completed CDS job logs: 30 days retention -> DELETE_ELIGIBLE -> delete.
      - Orphan temp NetCDF directories older than 2 hours not referenced by any PROCESSING job.
      - NEVER touches existing_grainrise_farmer_dashboard_climate_snapshots, announcements, or transactions.
    """
    if not _tables_available():
        return {"tables_ready": False, "datasets_deleted": 0, "jobs_deleted": 0, "temp_dirs_deleted": 0}

    datasets_deleted = 0
    jobs_deleted = 0
    temp_dirs_deleted = 0

    # 1. Verified DELETE_ELIGIBLE datasets (FOR UPDATE SKIP LOCKED)
    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT d.dataset_id
                FROM climate_regional_datasets d
                WHERE d.status = 'DELETE_ELIGIBLE'
                  AND d.delete_eligible_at IS NOT NULL
                  AND d.delete_eligible_at <= NOW()
                  AND (d.last_accessed_at IS NULL OR d.last_accessed_at < NOW() - INTERVAL %s MINUTE)
                  AND NOT EXISTS (
                      SELECT 1 FROM climate_cds_jobs j
                      WHERE j.dataset_id = d.dataset_id AND j.status = 'PROCESSING'
                  )
                FOR UPDATE SKIP LOCKED
                """,
                [VERIFIED_IDLE_READ_MINUTES],
            )
            ids_to_delete = [r[0] for r in cursor.fetchall()]
            if ids_to_delete:
                placeholders = ",".join(["%s"] * len(ids_to_delete))
                cursor.execute(
                    f"""
                    DELETE FROM climate_regional_datasets
                    WHERE dataset_id IN ({placeholders})
                      AND status = 'DELETE_ELIGIBLE'
                    """,
                    ids_to_delete,
                )
                datasets_deleted = cursor.rowcount

    # 2. Failed (14d) & Completed (30d) CDS job logs (never touches PROCESSING)
    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute(
                """
                UPDATE climate_cds_jobs
                SET status = 'DELETE_ELIGIBLE',
                    delete_eligible_at = COALESCE(delete_eligible_at, NOW())
                WHERE (status = 'FAILED' AND completed_at IS NOT NULL AND completed_at <= NOW() - INTERVAL %s DAY)
                   OR (status = 'COMPLETED' AND completed_at IS NOT NULL AND completed_at <= NOW() - INTERVAL %s DAY)
                """,
                [FAILED_JOB_RETENTION_DAYS, COMPLETED_JOB_RETENTION_DAYS],
            )
            cursor.execute(
                """
                DELETE FROM climate_cds_jobs
                WHERE status = 'DELETE_ELIGIBLE'
                  AND delete_eligible_at <= NOW()
                """
            )
            jobs_deleted = cursor.rowcount

    # 3. Orphan temp NetCDF cleanup (> 2 hours old, not referenced by active PROCESSING jobs)
    active_temp_paths = set()
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT temp_file_path FROM climate_cds_jobs WHERE status = 'PROCESSING' AND temp_file_path IS NOT NULL"
        )
        active_temp_paths = {str(r[0]) for r in cursor.fetchall() if r[0]}

    tmp_root = Path(tempfile.gettempdir())
    cutoff_ts = (datetime.now() - timedelta(hours=TEMP_ORPHAN_MAX_AGE_HOURS)).timestamp()
    for entry in tmp_root.glob("grainrise_climate_*"):
        try:
            if str(entry) in active_temp_paths:
                continue
            if entry.stat().st_mtime < cutoff_ts:
                if entry.is_dir():
                    shutil.rmtree(entry, ignore_errors=True)
                else:
                    entry.unlink(missing_ok=True)
                temp_dirs_deleted += 1
        except Exception:
            pass

    return {
        "tables_ready": True,
        "datasets_deleted": datasets_deleted,
        "jobs_deleted": jobs_deleted,
        "temp_dirs_deleted": temp_dirs_deleted,
    }


# ============================================================================
# IDEMPOTENT MONTHLY SYNC ENTRYPOINT (SCHEDULER & ON-DEMAND)
# ============================================================================

def _candidate_release_months():
    """
    Determine candidate Copernicus release months dynamically using Asia/Manila date.
    Never assumes calendar month is already published; tries latest plausible release first.
    """
    today = _manila_today()
    cur = (today.year, today.month)
    prev1 = _add_months(today.year, today.month, -1)
    prev2 = _add_months(today.year, today.month, -2)
    if today.day < 13:
        return [prev1, cur, prev2]
    return [cur, prev1, prev2]


def sync_climate_dataset(*, trigger_source="scheduler", with_daily_cleanup=False, client=None):
    """
    Idempotent, short-lived climate dataset synchronization:
      1. If an active PROCESSING job exists -> poll/reconcile it.
      2. Otherwise check if a newer Copernicus release month is needed compared to CURRENT.
      3. Optionally run daily cleanup once per day in the 03:00 Asia/Manila window.
    """
    if not _tables_available():
        return {"tables_ready": False, "action": "SCHEMA_NOT_DEPLOYED"}

    snapshot = get_lifecycle_status_snapshot()
    current = snapshot["current"]
    active_job = snapshot["processing_job"]

    result = {"tables_ready": True, "action": "UP_TO_DATE"}

    if active_job:
        init_date = active_job["initialization_month"]
        if isinstance(init_date, str):
            init_date = date.fromisoformat(init_date)
        action, job = reserve_or_get_processing_job(
            init_year=init_date.year,
            init_month=init_date.month,
            trigger_source=trigger_source,
        )
        if action == "ACQUIRED_FOR_POLL":
            result = execute_job_poll_and_finalize(job, client=client)
        elif action == "ACQUIRED_FOR_RECONCILE":
            result = reconcile_uncertain_submission(job, client=client)
        elif action == "ACQUIRED_FOR_SUBMIT":
            result = execute_job_submit(job, client=client)
        else:
            result = {"action": action, "job_id": active_job["job_id"]}
    else:
        current_init = current["initialization_month"] if current else None
        if isinstance(current_init, str):
            current_init = date.fromisoformat(current_init)

        for cand_year, cand_month in _candidate_release_months():
            cand_date = _month_start(cand_year, cand_month)
            if current_init and cand_date <= current_init:
                break  # Already have this release or newer as CURRENT

            action, job = reserve_or_get_processing_job(
                init_year=cand_year,
                init_month=cand_month,
                trigger_source=trigger_source,
            )
            if action == "ACQUIRED_FOR_SUBMIT":
                result = execute_job_submit(job, client=client)
                # If Copernicus says this month is not yet published, continue loop to previous month (if no CURRENT yet)
                if result.get("error_code") == "INIT_MONTH_UNAVAILABLE" and current_init is None:
                    continue
                break
            elif action == "ACQUIRED_FOR_POLL":
                result = execute_job_poll_and_finalize(job, client=client)
                break
            elif action == "ACQUIRED_FOR_RECONCILE":
                result = reconcile_uncertain_submission(job, client=client)
                break
            elif action == "COOLDOWN_ACTIVE":
                if current_init is None:
                    continue
                result = {"action": "COOLDOWN_ACTIVE", "candidate": cand_date.isoformat()}
                break
            elif action in ("ALREADY_VERIFIED", "LEASE_HELD_BY_OTHER"):
                result = {"action": action, "candidate": cand_date.isoformat()}
                break

    if with_daily_cleanup:
        now_pht = _manila_now()
        if now_pht.hour == 3:
            try:
                result["cleanup"] = cleanup_climate_lifecycle()
            except Exception as exc:
                logger.warning("Daily climate cleanup failed: %s", exc, exc_info=True)
                result["cleanup_error"] = str(exc)

    return result

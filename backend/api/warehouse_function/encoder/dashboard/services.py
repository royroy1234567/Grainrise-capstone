import datetime
import json
import logging
import os
import re
import threading
import requests

from django.core.cache import cache
from django.db import close_old_connections, connection, transaction
from django.utils import timezone

from api.account_admin_fnction.announcements.climate_lifecycle import (
    get_active_regional_dataset,
    slice_location_forecast_from_regional_grid,
)
from api.account_admin_fnction.announcements.climate_selectors import (
    resolve_forecast_location,
)
from .selectors import (
    get_active_warehouse_cds_snapshot,
    get_warehouse_branch_info,
    get_warehouse_inventory_summary,
)

logger = logging.getLogger("grainrise.warehouse_encoder.dashboard.services")

SNAPSHOT_LOCK_TTL_SECONDS = 90
_IN_PROCESS_LOCKS_GUARD = threading.Lock()
_IN_PROCESS_GENERATING_BRANCHES = set()

MONTH_SHORT_NAMES = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]
MONTH_FULL_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
]


def _clean_json_text(raw_text):
    """Strip markdown code fence blocks from AI response text."""
    if not raw_text:
        return ""
    text = raw_text.strip()
    match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", text)
    if match:
        return match.group(1).strip()
    return text


def _snapshot_lock_key(warehouse_profile_id):
    return f"grainrise:warehouse_encoder:cds_snap_lock:{int(warehouse_profile_id)}"


def _is_snapshot_due(snap, now=None):
    """Return True if snapshot refresh_due_at has been reached or is missing."""
    if not snap:
        return True
    now = now or timezone.now()
    refresh_due_at = snap.get("refresh_due_at")
    if not refresh_due_at:
        return True
    if isinstance(refresh_due_at, str):
        try:
            refresh_due_at = datetime.datetime.fromisoformat(
                refresh_due_at.replace("Z", "+00:00")
            )
        except Exception:
            return True
    if timezone.is_naive(refresh_due_at):
        refresh_due_at = timezone.make_aware(
            refresh_due_at, timezone.get_current_timezone()
        )
    return now >= refresh_due_at


def _build_branch_location_label(branch_info):
    """Format the actual Warehouse branch geographic location from DB fields."""
    if not branch_info:
        return ""
    barangay = str(branch_info.get("barangay") or "").strip()
    municipality = str(branch_info.get("municipality") or "").strip()
    province = str(branch_info.get("province") or "").strip()
    parts = [p for p in [municipality, province] if p]
    if parts:
        return ", ".join(parts)
    if barangay:
        return barangay
    return ""


def _build_branch_display_name(branch_info):
    if not branch_info:
        return "Warehouse Branch"
    b_name = str(branch_info.get("business_name") or "").strip()
    if b_name:
        return b_name
    org_name = str(branch_info.get("organization_name") or "").strip()
    if org_name:
        return org_name
    return "Warehouse Branch"


def _extract_three_month_climate_from_regional_dataset(branch_info):
    """
    Extract the current month and following two months (3-month window) for the
    authenticated Warehouse branch location STRICTLY from the existing six-month
    regional forecast stored in `climate_regional_datasets`.

    IMPORTANT:
    - Never calls Copernicus CDS directly.
    - Never fabricates fallback rainfall, temperature, or wind values.
    - Never substitutes hardcoded default provinces or municipalities.
    - Reuses `get_active_regional_dataset`, `resolve_forecast_location`, and
      `slice_location_forecast_from_regional_grid`.
    """
    if not branch_info:
        return {
            "available": False,
            "reason": "Warehouse branch profile could not be resolved.",
        }

    province = str(branch_info.get("province") or "").strip()
    city = str(branch_info.get("municipality") or "").strip()
    barangay = str(branch_info.get("barangay") or "").strip()

    if not province or not city:
        return {
            "available": False,
            "reason": (
                "Warehouse branch geographic location (municipality and province) "
                "is incomplete. Update branch location details to enable regional climate forecasts."
            ),
        }

    regional_dataset = get_active_regional_dataset(touch_access=True)
    if regional_dataset is None:
        return {
            "available": False,
            "reason": (
                "No validated 6-month Copernicus CDS regional climate dataset is "
                "currently available in the database."
            ),
        }

    display_parts = [p for p in [barangay, city, province, "Philippines"] if p]
    display_name = ", ".join(display_parts)
    short_location = f"{city}, {province}"

    loc_payload = {
        "country": "Philippines",
        "country_code": "PH",
        "province": province,
        "city": city,
        "display_name": display_name,
    }

    try:
        resolved = resolve_forecast_location(loc_payload)
        resolved_loc = resolved["location"]
        coords = resolved.get("coordinates") or {}
        lat = coords.get("latitude")
        lon = coords.get("longitude")
        if lat is None or lon is None:
            return {
                "available": False,
                "reason": f"Geographic coordinates for {short_location} could not be resolved.",
            }

        sliced = slice_location_forecast_from_regional_grid(
            regional_dataset,
            location=resolved_loc,
            latitude=lat,
            longitude=lon,
        )
    except Exception as exc:
        logger.warning(
            "Unable to extract regional climate forecast for warehouse location %s: %s",
            short_location,
            exc,
        )
        return {
            "available": False,
            "reason": f"Regional climate grid extraction failed for {short_location}.",
        }

    full_months = sliced.get("months") or []
    months_by_ym = {}
    for cm in full_months:
        try:
            key = (int(cm["year"]), int(cm["month_number"]))
            months_by_ym[key] = cm
        except (KeyError, TypeError, ValueError):
            continue

    today = timezone.localdate()
    cur_y, cur_m = today.year, today.month

    extracted_months = []
    rainfall_list = []
    temperature_list = []

    for offset in range(3):
        m_num = (cur_m - 1 + offset) % 12 + 1
        y_num = cur_y + ((cur_m - 1 + offset) // 12)
        matched = months_by_ym.get((y_num, m_num))
        if not matched:
            continue

        rain_val = matched.get("total_precipitation_mm")
        temp_val = matched.get("average_temperature_c")
        wind_val = matched.get("average_wind_speed_kmh")
        if rain_val is None or temp_val is None:
            continue

        month_label = f"{MONTH_FULL_NAMES[m_num - 1]} {y_num}"
        short_month = MONTH_SHORT_NAMES[m_num - 1]

        month_entry = {
            "lead_month": offset + 1,
            "year": y_num,
            "month_number": m_num,
            "month": month_label,
            "short_month": short_month,
            "total_precipitation_mm": round(float(rain_val), 1),
            "average_temperature_c": round(float(temp_val), 1),
            "average_wind_speed_kmh": (
                round(float(wind_val), 1) if wind_val is not None else None
            ),
        }
        extracted_months.append(month_entry)
        rainfall_list.append(
            {
                "month": month_label,
                "short_month": short_month,
                "rainfall_mm": month_entry["total_precipitation_mm"],
            }
        )
        temperature_list.append(
            {
                "month": month_label,
                "short_month": short_month,
                "temperature_c": month_entry["average_temperature_c"],
            }
        )

    if len(extracted_months) < 3:
        return {
            "available": False,
            "reason": (
                f"The current regional CDS dataset does not yet cover all 3 forecast months "
                f"starting {MONTH_FULL_NAMES[cur_m - 1]} {cur_y} for {short_location}."
            ),
        }

    forecast_start_date = datetime.date(
        extracted_months[0]["year"], extracted_months[0]["month_number"], 1
    )
    forecast_end_date = datetime.date(
        extracted_months[-1]["year"], extracted_months[-1]["month_number"], 1
    )

    climate_payload = {
        "source": "Copernicus Climate Data Store (CDS) Regional Grid",
        "dataset": sliced.get("dataset"),
        "dataset_id": sliced.get("dataset_id"),
        "dataset_status": sliced.get("dataset_status"),
        "location": short_location,
        "display_location": resolved_loc.get("display_name") or display_name,
        "province": province,
        "city": city,
        "barangay": barangay,
        "coordinates": {
            "latitude": round(float(lat), 6),
            "longitude": round(float(lon), 6),
        },
        "grid_point": (sliced.get("forecast_area") or {}).get("grid_point"),
        "initialization": sliced.get("initialization"),
        "forecast_period_label": f"{extracted_months[0]['month']} - {extracted_months[-1]['month']}",
        "months": extracted_months,
        "available": True,
    }

    return {
        "available": True,
        "forecast_start_month": forecast_start_date,
        "forecast_end_month": forecast_end_date,
        "climate_data": climate_payload,
        "rainfall_data": rainfall_list,
        "temperature_data": temperature_list,
    }


def _classify_risk_level(months):
    """Derive deterministic baseline storage risk tier from actual forecast months."""
    if not months:
        return "MODERATE"
    rain_vals = [float(m["total_precipitation_mm"]) for m in months if m.get("total_precipitation_mm") is not None]
    temp_vals = [float(m["average_temperature_c"]) for m in months if m.get("average_temperature_c") is not None]
    max_rain = max(rain_vals) if rain_vals else 0.0
    avg_temp = (sum(temp_vals) / len(temp_vals)) if temp_vals else 0.0

    if max_rain >= 160.0 or (avg_temp >= 29.0 and max_rain >= 100.0):
        return "HIGH"
    if max_rain >= 80.0 or avg_temp >= 27.5:
        return "MODERATE"
    return "LOW"


def _build_deterministic_shelf_health(branch_info, inventory_summary, climate_data):
    """
    Data-driven, Warehouse-specific 3-paragraph storage risk guidance + 5 actions
    used strictly as fallback when Gemini AI is unavailable.
    Never hardcodes locations, business names, counts, or climate values.
    Only analyzes milled rice and unmilled palay separately when those inventories exist.
    """
    branch_name = _build_branch_display_name(branch_info)
    location_label = climate_data.get("location") or _build_branch_location_label(branch_info) or "this warehouse branch"
    months = climate_data.get("months") or []
    risk_level = _classify_risk_level(months)

    # Paragraph 1 — Climate Analysis
    month_clauses = []
    for m in months:
        wind_part = (
            f", and average wind speed near {m['average_wind_speed_kmh']:.1f} km/h"
            if m.get("average_wind_speed_kmh") is not None
            else ""
        )
        month_clauses.append(
            f"{m['month']} projects {m['total_precipitation_mm']:.1f} mm of total rainfall, "
            f"an average temperature of {m['average_temperature_c']:.1f}°C{wind_part}"
        )

    wettest = max(months, key=lambda x: float(x.get("total_precipitation_mm") or 0.0)) if months else None
    driest = min(months, key=lambda x: float(x.get("total_precipitation_mm") or 0.0)) if months else None
    warmest = max(months, key=lambda x: float(x.get("average_temperature_c") or 0.0)) if months else None

    trend_sentence = ""
    if wettest and driest and wettest["month"] != driest["month"]:
        rain_diff = abs(float(wettest["total_precipitation_mm"]) - float(driest["total_precipitation_mm"]))
        trend_sentence = (
            f" Notably, rainfall shifts by {rain_diff:.1f} mm between {wettest['month']} "
            f"({wettest['total_precipitation_mm']:.1f} mm) and {driest['month']} "
            f"({driest['total_precipitation_mm']:.1f} mm), while temperatures peak around "
            f"{warmest['average_temperature_c']:.1f}°C in {warmest['month']}. "
            f"These seasonal shifts can alter ambient moisture load around storage structures "
            f"and require proactive ventilation and moisture-barrier adjustments."
        )

    para_1 = (
        f"Regional Copernicus CDS seasonal climate projections for {location_label} cover "
        f"{months[0]['month']} through {months[-1]['month']}: "
        + "; ".join(month_clauses)
        + "."
        + trend_sentence
    )

    # Paragraph 2 — Inventory-Specific Risk Analysis
    total_records = int(inventory_summary.get("total_product_records") or 0)
    total_variants = int(inventory_summary.get("total_active_variants") or 0)
    milled_count = int(inventory_summary.get("milled_count") or 0)
    unmilled_count = int(inventory_summary.get("unmilled_count") or 0)
    in_stock = int(inventory_summary.get("in_stock_count") or 0)
    low_stock = int(inventory_summary.get("low_stock_count") or 0)
    out_of_stock = int(inventory_summary.get("out_of_stock_count") or 0)
    near_expiry = int(inventory_summary.get("near_expiry_count") or 0)
    expired = int(inventory_summary.get("expired_count") or 0)

    class_parts = []
    if in_stock > 0:
        class_parts.append(f"{in_stock} in-stock")
    if low_stock > 0:
        class_parts.append(f"{low_stock} low-stock")
    if out_of_stock > 0:
        class_parts.append(f"{out_of_stock} out-of-stock")
    class_summary = ", ".join(class_parts) if class_parts else "0 active"

    expiry_note = ""
    if expired > 0 or near_expiry > 0:
        expiry_note = (
            f" Additionally, {expired} expired and {near_expiry} near-expiry record(s) "
            f"heighten the urgency of physical quality checks and rotation."
        )

    if milled_count > 0 and unmilled_count > 0:
        grain_detail = (
            f"Milled rice lots ({milled_count} record(s), {inventory_summary.get('milled_stock_kg', 0):,.1f} kg) "
            f"may become more vulnerable to ambient moisture absorption, discoloration (pangingitim), "
            f"bukbok (grain weevils), rice lice, and mold or fungal spoilage during warm or wetter periods. "
            f"Separately, unmilled palay holdings ({unmilled_count} record(s), "
            f"{inventory_summary.get('unmilled_stock_kg', 0):,.1f} kg) may face elevated risks of "
            f"heating, fungal contamination, and quality deterioration if airflow around stacked sacks is restricted."
        )
    elif milled_count > 0:
        grain_detail = (
            f"Because current active holdings consist of milled rice ({milled_count} record(s), "
            f"{inventory_summary.get('milled_stock_kg', 0):,.1f} kg), elevated ambient warmth and "
            f"rainfall-associated moisture may increase susceptibility to moisture absorption, mold, "
            f"fungal spoilage, grain discoloration (pangingitim), bukbok (grain weevils), rice lice, "
            f"and general quality deterioration if storage airflow or floor isolation is compromised."
        )
    elif unmilled_count > 0:
        grain_detail = (
            f"Because current holdings consist of unmilled palay ({unmilled_count} record(s), "
            f"{inventory_summary.get('unmilled_stock_kg', 0):,.1f} kg), warm and wet ambient "
            f"conditions may increase the risk of moisture absorption, fungal mold propagation, "
            f"bukbok (grain weevils), and quality deterioration during extended storage."
        )
    else:
        grain_detail = (
            "Although no active grain inventory weight is currently recorded, preparing storage bays "
            "against ambient moisture absorption, mold, discoloration (pangingitim), bukbok (grain weevils), "
            "and rice lice remains important prior to receiving incoming rice deliveries."
        )

    para_2 = (
        f"For {branch_name}, current warehouse inventory tracks {total_records} active product record(s) "
        f"across {total_variants} distinct variant(s) ({class_summary}). "
        f"{grain_detail}{expiry_note} This guidance reflects climate-based storage risk potential rather "
        f"than measured indoor moisture or confirmed pest conditions."
    )

    # Paragraph 3 — Overall Storage Impact
    total_kg = float(inventory_summary.get("total_stock_kg") or 0.0)
    priority_month = wettest["month"] if wettest else (months[0]["month"] if months else "the upcoming quarter")
    secondary_month = warmest["month"] if warmest else (months[-1]["month"] if months else "subsequent months")
    focus_phrase = (
        f"{priority_month} (highest projected rainfall at {wettest['total_precipitation_mm']:.1f} mm)"
        if wettest
        else priority_month
    )
    if warmest and wettest and warmest["month"] != wettest["month"]:
        focus_phrase += f" and {secondary_month} (highest projected mean temperature at {warmest['average_temperature_c']:.1f}°C)"

    para_3 = (
        f"Across the branch's total stored inventory weight of {total_kg:,.1f} kg, cumulative exposure to "
        f"projected seasonal weather could gradually increase risks to grain quality, sack integrity, "
        f"pest activity, and shelf-life preservation if preventive controls lapse. "
        f"Warehouse staff should schedule heightened preparation and monitoring ahead of {focus_phrase}, "
        f"aligning dispatch rotation and physical inspection routines to protect overall stock value."
    )

    explanation = f"{para_1}\n\n{para_2}\n\n{para_3}"

    recommended_actions = [
        (
            f"Elevate all stored rice sacks ({total_kg:,.1f} kg total) on dry wooden pallets at least "
            f"15–20 cm above the warehouse floor to reduce potential floor moisture transfer, especially entering {priority_month}."
        ),
        (
            f"Maintain at least 50 cm clearance between bag stacks and warehouse walls to improve "
            f"perimeter airflow and discourage hidden moisture pockets or bukbok (grain weevil) harborage."
        ),
        (
            f"Adjust warehouse ventilation windows and louvers based on {location_label} weather conditions—"
            f"opening airflow during drier, warmer daytime hours and closing openings during heavy rain events in {priority_month}."
        ),
        (
            f"Inspect roofs, gutters, downspouts, door seals, and perimeter walls for potential water-entry "
            f"points before the wetter conditions projected for {priority_month} ({wettest['total_precipitation_mm']:.1f} mm)."
            if wettest
            else "Inspect roofs, gutters, walls, and potential water-entry points before projected rainfall periods."
        ),
        (
            f"Conduct weekly sack inspections for early warning signs of bukbok (grain weevils), rice lice, "
            f"clumping, or discoloration (pangingitim), and enforce FIFO/FEFO rotation prioritizing older or "
            f"near-expiry stock across all {total_variants} active variant(s)."
        ),
    ]

    return {
        "shelf_health_risk_level": risk_level,
        "explanation": explanation,
        "recommended_actions": recommended_actions,
    }


def _execute_gemini_shelf_health(branch_info, inventory_summary, climate_data):
    """
    Invoke Gemini AI (reusing GrainRise's existing OpenAI-compatible AI endpoint config)
    to generate the 3-paragraph Warehouse-specific moisture & shelf health advisory
    and ~5 actionable storage recommendations.
    """
    api_key = os.getenv("GRAINRISE_AI_API_KEY")
    endpoint = os.getenv("GRAINRISE_AI_ENDPOINT")
    main_model = os.getenv("GRAINRISE_AI_MODEL", "gemini-2.5-flash")
    fallback_models_str = os.getenv(
        "GRAINRISE_AI_FALLBACK_MODELS",
        "gemini-2.5-flash,gemini-2.0-flash,gemini-flash-lite-latest",
    )
    timeout = int(os.getenv("GRAINRISE_AI_TIMEOUT_SECONDS", "30"))

    if not api_key or not endpoint:
        logger.warning("GRAINRISE_AI_API_KEY or endpoint not configured. Using deterministic warehouse guidance.")
        return None

    branch_name = _build_branch_display_name(branch_info)
    location_label = climate_data.get("location") or _build_branch_location_label(branch_info)
    months = climate_data.get("months") or []

    climate_lines = []
    for m in months:
        wind_text = (
            f", Avg Wind Speed {m['average_wind_speed_kmh']} km/h"
            if m.get("average_wind_speed_kmh") is not None
            else ""
        )
        climate_lines.append(
            f"- {m.get('month')}: Total Rainfall {m.get('total_precipitation_mm')} mm, "
            f"Avg Temperature {m.get('average_temperature_c')} °C{wind_text}"
        )
    climate_summary = "\n".join(climate_lines)

    has_milled = inventory_summary.get("milled_count", 0) > 0
    has_unmilled = inventory_summary.get("unmilled_count", 0) > 0

    if has_milled and has_unmilled:
        grain_scope_rule = (
            "The warehouse currently holds BOTH milled rice AND unmilled palay. "
            "Analyze milled rice and unmilled palay storage risks separately using their actual counts and weights."
        )
    elif has_milled:
        grain_scope_rule = (
            "The warehouse currently holds ONLY milled rice (0 unmilled palay lots). "
            "Analyze milled rice storage risks ONLY. Do NOT describe unmilled palay as being in stock."
        )
    elif has_unmilled:
        grain_scope_rule = (
            "The warehouse currently holds ONLY unmilled palay (0 milled rice lots). "
            "Analyze unmilled palay storage risks ONLY. Do NOT describe milled rice as being in stock."
        )
    else:
        grain_scope_rule = (
            "The warehouse currently has 0 kg recorded active stock. "
            "Discuss preventive warehouse readiness for incoming rice inventory without fabricating current stock."
        )

    preview_lines = []
    for p in (inventory_summary.get("products_preview") or [])[:8]:
        exp_str = f", Expiry {p['expiry_date']}" if p.get("expiry_date") else ""
        preview_lines.append(
            f"- {p.get('product_name')} ({p.get('grain_type')}): {p.get('stock_quantity')} kg{exp_str}"
        )
    products_preview_text = "\n".join(preview_lines) if preview_lines else "- No active stock records"

    system_instruction = (
        "You are GrainRise AI, an expert post-harvest and rice warehouse preservation specialist in the Philippines.\n"
        "Analyze regional Copernicus CDS 3-month climate forecast data and the Warehouse branch's ACTUAL inventory "
        "to generate a detailed, professional, branch-specific storage risk advisory.\n\n"
        "STRICT REQUIREMENTS:\n"
        "1. Structure `explanation` into EXACTLY 3 well-developed paragraphs separated by double newlines (\\n\\n):\n"
        "   - Paragraph 1 (Climate Analysis): Identify the Warehouse's actual geographic location. Analyze EACH of the 3 "
        "forecast months' rainfall (mm), average temperature (°C), and wind speed (km/h) where available with exact numbers "
        "and units. Explain significant monthly changes and their potential implications for warehouse storage conditions.\n"
        "   - Paragraph 2 (Inventory-Specific Risk Analysis): Identify the actual Warehouse business/branch name, "
        "actual product counts, and relevant stock classifications (in-stock, low-stock, out-of-stock, near-expiry/expired "
        "if applicable). Explain how forecast conditions may affect stored rice, including moisture absorption, mold, "
        "fungal spoilage, discoloration/pangingitim, bukbok (grain weevils), rice lice, and quality deterioration.\n"
        f"   - {grain_scope_rule}\n"
        "   - Paragraph 3 (Overall Storage Impact): Reference the actual total inventory weight in kilograms. Explain "
        "potential cumulative risks to grain quality, storage conditions, pest infestation, and inventory preservation, "
        "and identify upcoming forecast months requiring additional preparation or monitoring.\n"
        "2. NEVER present inferred humidity, moisture, pest infestation, or spoilage as measured or confirmed conditions. "
        "Frame all risks as climate-driven potential risks.\n"
        "3. Provide EXACTLY 5 specific, actionable recommendations in `recommended_actions`, referencing relevant forecast "
        "months, actual inventory conditions, and identified storage risks (pallet elevation, wall clearance, ventilation "
        "management, roof/gutter/water-entry inspection before wetter months, pest/sack inspection, FIFO/FEFO rotation).\n"
        "4. `shelf_health_risk_level` MUST be strictly one of: 'LOW', 'MODERATE', 'HIGH'.\n"
        "5. Output valid JSON ONLY matching the requested schema, with no markdown fences."
    )

    user_prompt = f"""
Warehouse Business/Branch Name: {branch_name}
Warehouse Geographic Location: {location_label}, Philippines

ACTUAL WAREHOUSE INVENTORY SUMMARY:
- Total Active Inventory Weight: {inventory_summary.get('total_stock_kg', 0)} kg
- Active Product Records: {inventory_summary.get('total_product_records', 0)} ({inventory_summary.get('total_active_variants', 0)} distinct variants)
- Stock Classifications: {inventory_summary.get('in_stock_count', 0)} In Stock (>=200 kg), {inventory_summary.get('low_stock_count', 0)} Low Stock (>0 & <200 kg), {inventory_summary.get('out_of_stock_count', 0)} Out of Stock (0 kg)
- Expiry Status: {inventory_summary.get('near_expiry_count', 0)} Near Expiry (<=45 days), {inventory_summary.get('expired_count', 0)} Expired
- Milled Rice Records: {inventory_summary.get('milled_count', 0)} ({inventory_summary.get('milled_stock_kg', 0)} kg)
- Unmilled Palay Records: {inventory_summary.get('unmilled_count', 0)} ({inventory_summary.get('unmilled_stock_kg', 0)} kg)
- Product Breakdown:
{products_preview_text}

3-MONTH REGIONAL CLIMATE FORECAST (Copernicus CDS Regional Grid):
{climate_summary}

Respond in strict JSON format:
{{
  "shelf_health_risk_level": "LOW" | "MODERATE" | "HIGH",
  "explanation": "<Paragraph 1: Climate Analysis>\\n\\n<Paragraph 2: Inventory-Specific Risk Analysis>\\n\\n<Paragraph 3: Overall Storage Impact>",
  "recommended_actions": [
    "<Specific actionable recommendation 1>",
    "<Specific actionable recommendation 2>",
    "<Specific actionable recommendation 3>",
    "<Specific actionable recommendation 4>",
    "<Specific actionable recommendation 5>"
  ]
}}
"""

    candidate_models = [main_model]
    if fallback_models_str:
        for fb in fallback_models_str.split(","):
            fb = fb.strip()
            if fb and fb not in candidate_models:
                candidate_models.append(fb)
    for safe_fb in ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-flash-lite-latest"]:
        if safe_fb not in candidate_models:
            candidate_models.append(safe_fb)

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }

    for cand in candidate_models:
        payload = {
            "model": cand,
            "messages": [
                {"role": "system", "content": system_instruction},
                {"role": "user", "content": user_prompt},
            ],
            "response_format": {"type": "json_object"},
            "temperature": 0.3,
        }
        try:
            logger.info("Calling GrainRise AI for Warehouse shelf health insight using model %s", cand)
            resp = requests.post(endpoint, headers=headers, json=payload, timeout=timeout)
            if resp.status_code == 200:
                res_json = resp.json()
                choices = res_json.get("choices", [])
                if choices and "message" in choices[0]:
                    content = choices[0]["message"].get("content", "")
                    clean_content = _clean_json_text(content)
                    parsed = json.loads(clean_content)
                    if (
                        isinstance(parsed, dict)
                        and parsed.get("shelf_health_risk_level")
                        and isinstance(parsed.get("explanation"), str)
                        and len(parsed.get("explanation", "").strip()) >= 120
                    ):
                        level = str(parsed.get("shelf_health_risk_level", "MODERATE")).strip().upper()
                        if level not in ("LOW", "MODERATE", "HIGH"):
                            level = _classify_risk_level(months)
                        actions = parsed.get("recommended_actions")
                        if not isinstance(actions, list) or len(actions) == 0:
                            fallback_det = _build_deterministic_shelf_health(
                                branch_info, inventory_summary, climate_data
                            )
                            actions = fallback_det["recommended_actions"]
                        else:
                            actions = [str(a).strip() for a in actions if str(a).strip()][:6]

                        parsed["shelf_health_risk_level"] = level
                        parsed["explanation"] = parsed["explanation"].strip()
                        parsed["recommended_actions"] = actions
                        logger.info(
                            "Received Warehouse AI shelf health insight from %s (Risk: %s)",
                            cand,
                            level,
                        )
                        return parsed
            logger.warning("AI model %s returned status %s: %s", cand, resp.status_code, resp.text[:160])
        except Exception as exc:
            logger.warning("Warehouse AI model %s failed: %s", cand, exc)

    return None


def _format_snapshot_payload(
    snap,
    *,
    snapshot_state="fresh",
    is_stale=False,
    is_generating=False,
    available=True,
    status_message=None,
):
    """Format database or transient snapshot dict into consistent JSON payload."""
    if not snap:
        return {
            "available": False,
            "snapshot_state": snapshot_state or "unavailable",
            "is_stale": False,
            "is_generating": bool(is_generating),
            "status_message": status_message or "Regional climate forecast is currently unavailable.",
            "climate_data": None,
            "rainfall_data": [],
            "temperature_data": [],
            "shelf_health_risk_level": None,
            "explanation": None,
            "recommended_actions": [],
        }

    res = dict(snap)
    for field in ("climate_data", "rainfall_data", "temperature_data", "recommended_actions"):
        if isinstance(res.get(field), str):
            try:
                res[field] = json.loads(res[field])
            except Exception:
                pass

    for date_field in ("forecast_start_month", "forecast_end_month", "generated_at", "refresh_due_at"):
        if res.get(date_field):
            res[date_field] = (
                res[date_field].isoformat()
                if hasattr(res[date_field], "isoformat")
                else str(res[date_field])
            )

    climate_dict = res.get("climate_data") if isinstance(res.get("climate_data"), dict) else {}
    res["location_name"] = climate_dict.get("location") or ""
    res["available"] = available
    res["snapshot_state"] = snapshot_state
    res["is_stale"] = bool(is_stale)
    res["is_generating"] = bool(is_generating)
    if status_message:
        res["status_message"] = status_message
    return res


def generate_and_store_warehouse_snapshot(warehouse_profile_id, *, pre_extracted=None):
    """
    Generate a new 7-day Warehouse snapshot from the existing 6-month regional
    CDS dataset + Gemini AI shelf health insight (with deterministic fallback),
    atomically deactivate previous active snapshots, and insert the new active row.

    Returns the newly stored snapshot dict, or raises RuntimeError if regional
    climate data cannot be extracted (preserving any prior active snapshot).
    """
    now = timezone.now()
    refresh_due_at = now + datetime.timedelta(days=7)

    branch_info = get_warehouse_branch_info(warehouse_profile_id)
    extracted = pre_extracted or _extract_three_month_climate_from_regional_dataset(branch_info)
    if not extracted or not extracted.get("available"):
        raise RuntimeError(
            (extracted or {}).get("reason")
            or "Regional climate dataset unavailable for this warehouse branch."
        )

    climate_data = extracted["climate_data"]
    rainfall_list = extracted["rainfall_data"]
    temperature_list = extracted["temperature_data"]
    forecast_start_date = extracted["forecast_start_month"]
    forecast_end_date = extracted["forecast_end_month"]

    inv_summary = get_warehouse_inventory_summary(warehouse_profile_id)

    ai_result = _execute_gemini_shelf_health(branch_info, inv_summary, climate_data)
    if not ai_result:
        logger.info(
            "Gemini AI unavailable for warehouse_profile_id=%s; using deterministic warehouse analysis.",
            warehouse_profile_id,
        )
        ai_result = _build_deterministic_shelf_health(branch_info, inv_summary, climate_data)

    risk_level = ai_result.get("shelf_health_risk_level") or _classify_risk_level(
        climate_data.get("months") or []
    )
    explanation = ai_result.get("explanation") or ""
    recommended_actions = ai_result.get("recommended_actions") or []

    sql_lock_existing = """
        SELECT dashboard_snap_id
        FROM warehouse_inventory_dashboard_quick_cds_snap
        WHERE warehouse_profile_id = %s
          AND status = 'active'
        FOR UPDATE
    """
    sql_deactivate = """
        UPDATE warehouse_inventory_dashboard_quick_cds_snap
        SET status = 'inactive'
        WHERE warehouse_profile_id = %s
          AND status = 'active'
    """
    sql_insert = """
        INSERT INTO warehouse_inventory_dashboard_quick_cds_snap (
            warehouse_profile_id,
            forecast_start_month,
            forecast_end_month,
            climate_data,
            rainfall_data,
            temperature_data,
            shelf_health_risk_level,
            explanation,
            recommended_actions,
            generated_at,
            refresh_due_at,
            status
        ) VALUES (
            %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'active'
        )
    """

    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute(sql_lock_existing, [warehouse_profile_id])
            cursor.fetchall()
            cursor.execute(sql_deactivate, [warehouse_profile_id])
            cursor.execute(
                sql_insert,
                [
                    warehouse_profile_id,
                    forecast_start_date,
                    forecast_end_date,
                    json.dumps(climate_data),
                    json.dumps(rainfall_list),
                    json.dumps(temperature_list),
                    risk_level,
                    explanation,
                    json.dumps(recommended_actions),
                    now,
                    refresh_due_at,
                ],
            )
            new_id = cursor.lastrowid

    logger.info(
        "Stored new active 7-day warehouse CDS snapshot %s for warehouse_profile_id=%s",
        new_id,
        warehouse_profile_id,
    )

    return {
        "dashboard_snap_id": new_id,
        "warehouse_profile_id": warehouse_profile_id,
        "forecast_start_month": forecast_start_date,
        "forecast_end_month": forecast_end_date,
        "climate_data": climate_data,
        "rainfall_data": rainfall_list,
        "temperature_data": temperature_list,
        "shelf_health_risk_level": risk_level,
        "explanation": explanation,
        "recommended_actions": recommended_actions,
        "generated_at": now,
        "refresh_due_at": refresh_due_at,
        "status": "active",
    }


def _acquire_branch_generation_lock(warehouse_profile_id):
    """
    Cross-thread + cross-worker concurrency guard using Django cache lock
    plus in-process tracking set.
    """
    key = _snapshot_lock_key(warehouse_profile_id)
    with _IN_PROCESS_LOCKS_GUARD:
        if warehouse_profile_id in _IN_PROCESS_GENERATING_BRANCHES:
            return False
        try:
            acquired = cache.add(key, "1", timeout=SNAPSHOT_LOCK_TTL_SECONDS)
        except Exception:
            acquired = True
        if not acquired:
            return False
        _IN_PROCESS_GENERATING_BRANCHES.add(warehouse_profile_id)
        return True


def _release_branch_generation_lock(warehouse_profile_id):
    key = _snapshot_lock_key(warehouse_profile_id)
    with _IN_PROCESS_LOCKS_GUARD:
        _IN_PROCESS_GENERATING_BRANCHES.discard(warehouse_profile_id)
    try:
        cache.delete(key)
    except Exception:
        pass


def _is_branch_generating(warehouse_profile_id):
    with _IN_PROCESS_LOCKS_GUARD:
        if warehouse_profile_id in _IN_PROCESS_GENERATING_BRANCHES:
            return True
    try:
        return bool(cache.get(_snapshot_lock_key(warehouse_profile_id)))
    except Exception:
        return False


def _trigger_background_snapshot_generation(warehouse_profile_id, *, pre_extracted=None):
    """
    Launch asynchronous snapshot generation in a daemon thread so ordinary
    Dashboard loading is never blocked by slow Gemini AI responses.
    """
    if not _acquire_branch_generation_lock(warehouse_profile_id):
        logger.debug(
            "Snapshot generation already in progress for warehouse_profile_id=%s",
            warehouse_profile_id,
        )
        return False

    def _worker():
        try:
            close_old_connections()
            # Re-check DB in case another worker already persisted a fresh snapshot
            latest = get_active_warehouse_cds_snapshot(warehouse_profile_id)
            if latest and not _is_snapshot_due(latest):
                return
            generate_and_store_warehouse_snapshot(
                warehouse_profile_id,
                pre_extracted=pre_extracted,
            )
        except Exception as exc:
            logger.warning(
                "Background warehouse CDS snapshot generation failed for warehouse_profile_id=%s: %s",
                warehouse_profile_id,
                exc,
            )
        finally:
            _release_branch_generation_lock(warehouse_profile_id)
            close_old_connections()

    t = threading.Thread(
        target=_worker,
        name=f"wh-cds-snap-{warehouse_profile_id}",
        daemon=True,
    )
    t.start()
    return True


def get_or_refresh_warehouse_cds_snapshot(
    warehouse_profile_id,
    *,
    allow_background=True,
    force_sync=False,
):
    """
    Retrieve or refresh the 7-day 3-month regional CDS + AI shelf health snapshot
    for `warehouse_profile_id`.

    Rules enforced:
    1. While active snapshot is valid (now < refresh_due_at): pure DB read only.
       No CDS call, no Gemini call.
    2. When active snapshot is expired (now >= refresh_due_at):
       - If allow_background and not force_sync: trigger non-blocking background
         renewal and immediately return the last usable active snapshot marked stale.
       - If force_sync: renew synchronously under lock; on failure preserve and
         return the existing active snapshot marked stale.
    3. When no active snapshot exists:
       - Slice 3-month climate immediately from `climate_regional_datasets` (never calls CDS).
       - If regional climate data or branch location is unavailable, return explicit
         unavailable payload without fabricating forecasts.
       - If force_sync: generate and store synchronously.
       - If allow_background: trigger background AI generation + storage and return
         the real 3-month climate data immediately with `snapshot_state='generating'`.
    """
    active_snap = get_active_warehouse_cds_snapshot(warehouse_profile_id)
    now = timezone.now()

    if active_snap:
        if not _is_snapshot_due(active_snap, now=now):
            return _format_snapshot_payload(
                active_snap,
                snapshot_state="fresh",
                is_stale=False,
                is_generating=False,
                available=True,
            )

        # Snapshot is expired (due for 7-day renewal)
        if force_sync or not allow_background:
            if not _acquire_branch_generation_lock(warehouse_profile_id):
                return _format_snapshot_payload(
                    active_snap,
                    snapshot_state="stale_refreshing",
                    is_stale=True,
                    is_generating=True,
                    available=True,
                    status_message="Weekly snapshot renewal is currently in progress. Displaying last saved snapshot.",
                )
            try:
                new_snap = generate_and_store_warehouse_snapshot(warehouse_profile_id)
                return _format_snapshot_payload(
                    new_snap,
                    snapshot_state="fresh",
                    is_stale=False,
                    is_generating=False,
                    available=True,
                )
            except Exception as exc:
                logger.warning(
                    "Warehouse CDS snapshot renewal failed for branch %s: %s. Preserving active snapshot.",
                    warehouse_profile_id,
                    exc,
                )
                return _format_snapshot_payload(
                    active_snap,
                    snapshot_state="stale",
                    is_stale=True,
                    is_generating=False,
                    available=True,
                    status_message="Showing last available snapshot; weekly climate/AI renewal is temporarily unavailable.",
                )
            finally:
                _release_branch_generation_lock(warehouse_profile_id)

        # Non-blocking background renewal: immediately serve last usable snapshot
        _trigger_background_snapshot_generation(warehouse_profile_id)
        return _format_snapshot_payload(
            active_snap,
            snapshot_state="stale_refreshing",
            is_stale=True,
            is_generating=True,
            available=True,
            status_message="Displaying last usable snapshot while refreshing weekly climate insight in the background.",
        )

    # No active snapshot yet — extract 3-month climate from existing regional dataset
    branch_info = get_warehouse_branch_info(warehouse_profile_id)
    extracted = _extract_three_month_climate_from_regional_dataset(branch_info)
    if not extracted or not extracted.get("available"):
        return _format_snapshot_payload(
            None,
            snapshot_state="unavailable",
            is_stale=False,
            is_generating=False,
            available=False,
            status_message=(extracted or {}).get("reason")
            or "Regional 3-month climate forecast is currently unavailable.",
        )

    if force_sync or not allow_background:
        if not _acquire_branch_generation_lock(warehouse_profile_id):
            return _format_snapshot_payload(
                {
                    "warehouse_profile_id": warehouse_profile_id,
                    "forecast_start_month": extracted["forecast_start_month"],
                    "forecast_end_month": extracted["forecast_end_month"],
                    "climate_data": extracted["climate_data"],
                    "rainfall_data": extracted["rainfall_data"],
                    "temperature_data": extracted["temperature_data"],
                    "shelf_health_risk_level": _classify_risk_level(
                        extracted["climate_data"].get("months") or []
                    ),
                    "explanation": None,
                    "recommended_actions": [],
                },
                snapshot_state="generating",
                is_stale=False,
                is_generating=True,
                available=True,
                status_message="Generating 7-day AI moisture & shelf health snapshot...",
            )
        try:
            new_snap = generate_and_store_warehouse_snapshot(
                warehouse_profile_id,
                pre_extracted=extracted,
            )
            return _format_snapshot_payload(
                new_snap,
                snapshot_state="fresh",
                is_stale=False,
                is_generating=False,
                available=True,
            )
        except Exception as exc:
            logger.warning(
                "Initial warehouse snapshot generation failed for branch %s: %s",
                warehouse_profile_id,
                exc,
            )
            return _format_snapshot_payload(
                {
                    "warehouse_profile_id": warehouse_profile_id,
                    "forecast_start_month": extracted["forecast_start_month"],
                    "forecast_end_month": extracted["forecast_end_month"],
                    "climate_data": extracted["climate_data"],
                    "rainfall_data": extracted["rainfall_data"],
                    "temperature_data": extracted["temperature_data"],
                    "shelf_health_risk_level": _classify_risk_level(
                        extracted["climate_data"].get("months") or []
                    ),
                    "explanation": None,
                    "recommended_actions": [],
                },
                snapshot_state="unavailable",
                is_stale=False,
                is_generating=False,
                available=True,
                status_message="Climate forecast loaded, but AI shelf health snapshot could not be generated right now.",
            )
        finally:
            _release_branch_generation_lock(warehouse_profile_id)

    # Non-blocking initial generation: return sliced climate data right away & generate AI in background
    _trigger_background_snapshot_generation(
        warehouse_profile_id,
        pre_extracted=extracted,
    )
    return _format_snapshot_payload(
        {
            "warehouse_profile_id": warehouse_profile_id,
            "forecast_start_month": extracted["forecast_start_month"],
            "forecast_end_month": extracted["forecast_end_month"],
            "climate_data": extracted["climate_data"],
            "rainfall_data": extracted["rainfall_data"],
            "temperature_data": extracted["temperature_data"],
            "shelf_health_risk_level": _classify_risk_level(
                extracted["climate_data"].get("months") or []
            ),
            "explanation": None,
            "recommended_actions": [],
        },
        snapshot_state="generating",
        is_stale=False,
        is_generating=True,
        available=True,
        status_message="Generating 7-day AI moisture & shelf health snapshot from regional climate data...",
    )


def get_current_snapshot_status_only(warehouse_profile_id):
    """
    Lightweight polling helper for `/climate-snapshot/`:
    Reads the current DB snapshot without triggering new CDS or AI jobs.
    """
    active_snap = get_active_warehouse_cds_snapshot(warehouse_profile_id)
    generating = _is_branch_generating(warehouse_profile_id)

    if active_snap:
        due = _is_snapshot_due(active_snap)
        if not due:
            return _format_snapshot_payload(
                active_snap,
                snapshot_state="fresh",
                is_stale=False,
                is_generating=False,
                available=True,
            )
        return _format_snapshot_payload(
            active_snap,
            snapshot_state="stale_refreshing" if generating else "stale",
            is_stale=True,
            is_generating=generating,
            available=True,
        )

    if generating:
        branch_info = get_warehouse_branch_info(warehouse_profile_id)
        extracted = _extract_three_month_climate_from_regional_dataset(branch_info)
        if extracted and extracted.get("available"):
            return _format_snapshot_payload(
                {
                    "warehouse_profile_id": warehouse_profile_id,
                    "forecast_start_month": extracted["forecast_start_month"],
                    "forecast_end_month": extracted["forecast_end_month"],
                    "climate_data": extracted["climate_data"],
                    "rainfall_data": extracted["rainfall_data"],
                    "temperature_data": extracted["temperature_data"],
                    "shelf_health_risk_level": _classify_risk_level(
                        extracted["climate_data"].get("months") or []
                    ),
                    "explanation": None,
                    "recommended_actions": [],
                },
                snapshot_state="generating",
                is_stale=False,
                is_generating=True,
                available=True,
                status_message="Generating 7-day AI moisture & shelf health snapshot...",
            )

    return _format_snapshot_payload(
        None,
        snapshot_state="unavailable",
        is_stale=False,
        is_generating=False,
        available=False,
        status_message="Regional climate forecast or snapshot is currently unavailable.",
    )

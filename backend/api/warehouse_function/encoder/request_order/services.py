import datetime
from decimal import Decimal, InvalidOperation
import json
import logging
import os
from pathlib import Path
import re
import secrets
from zoneinfo import ZoneInfo

from django.conf import settings
from django.db import IntegrityError, connection, transaction
from django.utils import timezone

from .forecasting import (
    build_persistable_forecast_payload,
    verify_forecast_snapshot,
)
from .selectors import (
    get_warehouse_branch_info,
    get_warehouse_product_for_request,
    resolve_registered_miller_product_match,
)

logger = logging.getLogger("grainrise.warehouse_encoder.request_order.services")

PH_TZ = ZoneInfo("Asia/Manila")
ALLOWED_IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}
ALLOWED_IMAGE_CONTENT_TYPES = {"image/png", "image/jpeg", "image/webp"}
MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB
MAX_NOTES_TEXT_LENGTH = 500


def _now_ph():
    return timezone.localtime(timezone.now(), PH_TZ)


def _today_ph():
    return _now_ph().date()


# ============================================================
# BATCH NUMBER GENERATION (APPROVED WAREHOUSE FORMAT)
# ============================================================

def _extract_supplier_initials(supplier_name):
    """
    Extract uppercase initials from supplier business name.
    Example: 'Riggie Grains' -> 'RG', 'Riggie Grains 10' -> 'RG', 'GrainRise' -> 'GR'.
    """
    words = re.findall(r"[A-Za-z]+", str(supplier_name or "").strip())
    if len(words) >= 2:
        return "".join(w[0] for w in words).upper()[:10]
    if len(words) == 1:
        token = words[0].upper()
        return (token[:2] if len(token) >= 2 else token.ljust(2, "X"))
    return "SP"


def build_warehouse_batch_number(product_name, warehouse_business_name, supplier_business_name, now_dt=None):
    """
    Generate the exact approved Warehouse purchase request batch number:
        XXX - XX - SUPPLIER_INITIALS - MMDDYYYY - HHMM
    - XXX: First 3 alphabetic letters of product name (uppercase)
    - XX: First 2 alphabetic letters of Warehouse branch business name (uppercase)
    - SUPPLIER_INITIALS: Initials of supplier business name (uppercase)
    - MMDDYYYY: Current date in Asia/Manila
    - HHMM: Current time in 24-hour format in Asia/Manila
    """
    now_ph = now_dt if now_dt is not None else _now_ph()
    if timezone.is_aware(now_ph):
        now_ph = now_ph.astimezone(PH_TZ)

    clean_prod = re.sub(r"[^A-Za-z]", "", str(product_name or "")).upper()
    xxx = (clean_prod[:3] or "RCE").ljust(3, "X")

    clean_branch = re.sub(r"[^A-Za-z]", "", str(warehouse_business_name or "")).upper()
    xx = (clean_branch[:2] or "WH").ljust(2, "X")

    supplier_initials = _extract_supplier_initials(supplier_business_name)
    mmddyyyy = now_ph.strftime("%m%d%Y")
    hhmm = now_ph.strftime("%H%M")

    return f"{xxx} - {xx} - {supplier_initials} - {mmddyyyy} - {hhmm}"


def ensure_unique_warehouse_batch_number(batch_no):
    """
    Verify uniqueness of `batch_no` in `warehouse_purchase_requests` WITHOUT
    appending arbitrary suffixes or altering the approved format.
    Raises ConflictError (subclass of ValueError) on genuine abbreviation collision.
    """
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT purchase_request_id FROM warehouse_purchase_requests WHERE batch_no = %s LIMIT 1",
            [batch_no],
        )
        if cursor.fetchone() is not None:
            raise BatchCollisionError(
                f"Batch number '{batch_no}' was already issued during this minute due to "
                f"matching name abbreviations. Please wait until the next minute and submit again."
            )
    return batch_no


class BatchCollisionError(ValueError):
    """Raised when an approved-format batch number collides within the same minute."""


class DuplicateOngoingRequestError(ValueError):
    """Raised when a warehouse branch already has an ongoing request for the variant."""


# ============================================================
# INPUT VALIDATION HELPERS
# ============================================================

def validate_order_quantity(raw_value):
    if raw_value is None or str(raw_value).strip() == "":
        raise ValueError("Order quantity is required.")
    cleaned = str(raw_value).strip().replace(",", "")
    try:
        dec = Decimal(cleaned)
    except (InvalidOperation, TypeError, ValueError):
        raise ValueError("Order quantity must be a valid positive number.")
    if not dec.is_finite() or dec <= Decimal("0"):
        raise ValueError("Order quantity must be greater than zero.")
    if dec.as_tuple().exponent < -2:
        raise ValueError("Order quantity may have at most 2 decimal places.")
    if dec > Decimal("999999999.99"):
        raise ValueError("Order quantity exceeds allowed maximum.")
    return dec.quantize(Decimal("0.01"))


def _parse_ph_date(raw_val, field_label):
    if raw_val is None or str(raw_val).strip() == "":
        raise ValueError(f"{field_label} is required.")
    if isinstance(raw_val, datetime.datetime):
        return raw_val.date()
    if isinstance(raw_val, datetime.date):
        return raw_val
    val_str = str(raw_val).strip()[:10]
    try:
        return datetime.date.fromisoformat(val_str)
    except ValueError:
        raise ValueError(f"{field_label} must be a valid YYYY-MM-DD date.")


def validate_target_dates(target_arrival_raw, required_by_raw):
    """
    Enforce Philippine local date rules:
    - Target Arrival Date >= today_ph + 3 days
    - Required By Date >= Target Arrival Date + 4 days
    """
    today = _today_ph()
    min_arrival = today + datetime.timedelta(days=3)

    target_arrival = _parse_ph_date(target_arrival_raw, "Target Arrival Date")
    required_by = _parse_ph_date(required_by_raw, "Required By Date")

    if target_arrival < min_arrival:
        raise ValueError(
            f"Target Arrival Date must be at least 3 days from today ({min_arrival.isoformat()} or later)."
        )

    min_required = target_arrival + datetime.timedelta(days=4)
    if required_by < min_required:
        raise ValueError(
            f"Required By Date must be at least 4 days after Target Arrival Date "
            f"({min_required.isoformat()} or later)."
        )

    return target_arrival, required_by


def sanitize_request_notes(raw_notes):
    """
    Sanitize optional RichTextEditor HTML instructions and enforce 500 plain-text chars.
    """
    if raw_notes is None:
        return None
    html = str(raw_notes).strip()
    if not html:
        return None

    # Strip script/style/iframe/object/embed tags and inline JS event handlers
    html = re.sub(r"<\s*(script|style|iframe|object|embed)[^>]*>[\s\S]*?<\s*/\s*\1\s*>", "", html, flags=re.IGNORECASE)
    html = re.sub(r"<\s*(script|style|iframe|object|embed)[^>]*/?\s*>", "", html, flags=re.IGNORECASE)
    html = re.sub(r"\s+on[a-z]+\s*=\s*(\"[^\"]*\"|'[^']*'|[^\s>]+)", "", html, flags=re.IGNORECASE)
    html = re.sub(r"javascript\s*:", "", html, flags=re.IGNORECASE)

    plain = re.sub(r"<[^>]*>", "", html)
    plain = plain.replace("&nbsp;", " ").replace("\u00a0", " ").strip()
    if not plain:
        return None

    if len(plain) > MAX_NOTES_TEXT_LENGTH:
        raise ValueError(
            f"Additional instructions must not exceed {MAX_NOTES_TEXT_LENGTH} characters "
            f"(currently {len(plain)} characters)."
        )

    return html


def save_replacement_attachment(uploaded_file, warehouse_profile_id):
    """
    Validate and save optional replacement purchase-request image into
    `MEDIA_ROOT/warehouse_purchase_requests/<warehouse_profile_id>/`.
    Never modifies the original `warehouse_products.product_image`.
    Returns `(relative_media_path, absolute_file_path)`.
    """
    if uploaded_file is None:
        return None, None

    file_size = getattr(uploaded_file, "size", 0) or 0
    if file_size <= 0:
        raise ValueError("Uploaded replacement photo is empty.")
    if file_size > MAX_IMAGE_SIZE_BYTES:
        raise ValueError("Replacement photo must not exceed 10 MB.")

    orig_name = str(getattr(uploaded_file, "name", "") or "").strip()
    ext = Path(orig_name).suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise ValueError("Only PNG, JPG, JPEG, and WEBP image files are accepted.")

    content_type = str(getattr(uploaded_file, "content_type", "") or "").lower().strip()
    if content_type and content_type not in ALLOWED_IMAGE_CONTENT_TYPES:
        raise ValueError("Invalid image MIME type. Only PNG, JPG, JPEG, and WEBP are accepted.")

    media_root = Path(getattr(settings, "MEDIA_ROOT", "") or "media")
    rel_dir = Path("warehouse_purchase_requests") / str(int(warehouse_profile_id))
    target_dir = media_root / rel_dir
    target_dir.mkdir(parents=True, exist_ok=True)

    timestamp = _now_ph().strftime("%Y%m%d_%H%M%S")
    rand_hex = secrets.token_hex(6)
    filename = f"req_{timestamp}_{rand_hex}{ext}"

    abs_path = target_dir / filename
    with open(abs_path, "wb") as dest:
        for chunk in uploaded_file.chunks():
            dest.write(chunk)

    rel_path = f"{rel_dir.as_posix()}/{filename}"
    return rel_path, abs_path


def _cleanup_saved_file(abs_path):
    if not abs_path:
        return
    try:
        if os.path.isfile(abs_path):
            os.remove(abs_path)
    except Exception:
        logger.warning("Could not remove orphaned replacement attachment: %s", abs_path)


def _parse_forecast_input(forecast_data_raw):
    if forecast_data_raw is None:
        raise ValueError("Demand forecast data is required before submitting this request.")
    if isinstance(forecast_data_raw, str):
        try:
            parsed = json.loads(forecast_data_raw)
        except json.JSONDecodeError:
            raise ValueError("Invalid demand forecast JSON payload.")
    elif isinstance(forecast_data_raw, dict):
        parsed = forecast_data_raw
    else:
        raise ValueError("Invalid demand forecast payload.")

    if not isinstance(parsed, dict):
        raise ValueError("Invalid demand forecast payload.")
    return parsed


# ============================================================
# ATOMIC REQUEST ORDER CREATION
# ============================================================

def create_warehouse_encoder_request_order(
    *,
    warehouse_profile_id,
    warehouse_employee_id,
    product_id,
    supplier_key=None,
    supplier_profile_id=None,
    external_contact_id=None,
    order_quantity,
    target_arrival_date,
    required_by_date,
    notes=None,
    replacement_file=None,
    forecast_data=None,
    forecast_token=None,
):
    """
    Create a Warehouse Encoder internal purchase request atomically:
    1. Validate inputs (quantity, dates, notes, forecast signature & integrity).
    2. Save optional replacement image outside original inventory record.
    3. Inside ONE `transaction.atomic()`:
       - Acquire branch-level row lock (`SELECT ... FROM warehouse_profiles WHERE warehouse_profile_id = %s FOR UPDATE`)
         to prevent concurrent same-branch duplicate requests across suppliers/batches/encoders.
       - Revalidate product & supplier eligibility + ongoing branch-scoped duplicate check.
       - For registered GRAINRISE Millers, resolve `miller_product_id` ONLY on an
         unambiguous active non-expired match (under `FOR UPDATE`), and validate availability.
         Do NOT deduct supplier inventory or create `miller_online_customer` orders.
       - Generate server-side `batch_no` in exact approved format and validate uniqueness.
       - Insert into `warehouse_purchase_requests` (`status = 'requested'`).
       - Insert into `warehouse_inbound_date_requirements`.
       - Insert exact verified forecast snapshot into
         `warehouse_demand_forecasting_support_from_request_orders`.
    """
    # Step 1: Pure input validations before touching disk or locks
    if not product_id:
        raise ValueError("Product selection is required.")
    try:
        clean_product_id = int(product_id)
    except (TypeError, ValueError):
        raise ValueError("Invalid product_id.")

    order_qty_dec = validate_order_quantity(order_quantity)
    target_arrival_dt, required_by_dt = validate_target_dates(target_arrival_date, required_by_date)
    clean_notes = sanitize_request_notes(notes)

    forecast_payload = _parse_forecast_input(forecast_data)
    token_value = forecast_token or forecast_payload.get("forecast_token")

    # Validate forecast numeric & explanation basics
    try:
        rec_qty_val = float(forecast_payload.get("recommended_quantity"))
    except (TypeError, ValueError):
        raise ValueError("Demand forecast recommended_quantity is missing or invalid.")
    if rec_qty_val <= 0:
        raise ValueError("Demand forecast recommended_quantity must be greater than zero.")

    try:
        base_qty_val = float(forecast_payload.get("baseline_forecast_quantity"))
    except (TypeError, ValueError):
        raise ValueError("Demand forecast baseline_forecast_quantity is missing or invalid.")
    if base_qty_val < 0:
        raise ValueError("Demand forecast baseline_forecast_quantity cannot be negative.")

    explanation_val = str(forecast_payload.get("explanation") or "").strip()
    if not explanation_val:
        raise ValueError("Demand forecast explanation is required.")

    forecast_month_str = str(forecast_payload.get("forecast_month") or "").strip()[:10]
    try:
        forecast_month_dt = datetime.date.fromisoformat(forecast_month_str)
    except ValueError:
        raise ValueError("Demand forecast month is missing or invalid.")

    climate_snap = (
        forecast_payload.get("climate_snapshot")
        if isinstance(forecast_payload.get("climate_snapshot"), dict)
        else (
            forecast_payload.get("cds_climate")
            if isinstance(forecast_payload.get("cds_climate"), dict)
            else {}
        )
    )

    persistable_forecast = build_persistable_forecast_payload(
        forecast_payload,
        climate_snap,
        forecast_month_dt.isoformat(),
    )

    # Step 2: Optional replacement file saved safely (cleaned up if transaction fails)
    saved_rel_photo = None
    saved_abs_photo = None
    if replacement_file is not None:
        saved_rel_photo, saved_abs_photo = save_replacement_attachment(
            replacement_file, warehouse_profile_id
        )

    try:
        with transaction.atomic():
            # Branch-level lock serializes concurrent request submissions for the same branch
            with connection.cursor() as cursor:
                cursor.execute(
                    """
                    SELECT warehouse_profile_id, business_name, organization_name
                    FROM warehouse_profiles
                    WHERE warehouse_profile_id = %s
                    FOR UPDATE
                    """,
                    [int(warehouse_profile_id)],
                )
                branch_lock_row = cursor.fetchone()
                if branch_lock_row is None:
                    raise ValueError("Authenticated warehouse branch profile was not found.")
                locked_business_name = (branch_lock_row[1] or branch_lock_row[2] or "Warehouse").strip()

            # Revalidate product, supplier ownership, healthy exclusion, and branch-scoped duplicate rule
            try:
                product = get_warehouse_product_for_request(
                    warehouse_profile_id=warehouse_profile_id,
                    product_id=clean_product_id,
                    supplier_profile_id=supplier_profile_id,
                    external_contact_id=external_contact_id,
                    supplier_key=supplier_key,
                )
            except ValueError as exc:
                msg = str(exc)
                if "ongoing purchase request" in msg.lower():
                    raise DuplicateOngoingRequestError(msg) from exc
                raise

            # Cryptographically verify token signature, expiration, branch, employee,
            # product, supplier, and submitted values; obtain the authoritative
            # server-generated snapshot for persistence.
            authoritative_forecast = verify_forecast_snapshot(
                forecast_token=token_value,
                warehouse_profile_id=warehouse_profile_id,
                warehouse_employee_id=warehouse_employee_id,
                product_id=product["product_id"],
                supplier_key=product["supplier_key"],
                persistable_payload=persistable_forecast,
            )
            auth_forecast_month_dt = datetime.date.fromisoformat(
                str(authoritative_forecast["forecast_month"])[:10]
            )

            # Registered GRAINRISE Miller matching & availability validation
            resolved_miller_product_id = None
            miller_match_info = {
                "resolution_status": "not_applicable",
                "miller_product_id": None,
                "available_stock_kg": None,
                "allocation_note": None,
            }
            if product["supplier_source"] == "grainrise" and product["supplier_profile_id"] is not None:
                miller_match_info = resolve_registered_miller_product_match(
                    product["supplier_profile_id"],
                    product["product_name"],
                    for_update=True,
                )
                res_status = miller_match_info["resolution_status"]
                if res_status == "out_of_stock":
                    raise ValueError(
                        f"The selected registered GRAINRISE Miller ({product['supplier_display_name']}) "
                        f"currently has no available non-expired active stock for '{product['product_name']}'."
                    )
                if res_status == "unambiguous":
                    avail_dec = Decimal(str(miller_match_info["available_stock_kg"]))
                    if order_qty_dec > avail_dec:
                        raise ValueError(
                            f"Requested quantity ({order_qty_dec:,.2f} kg) exceeds available stock "
                            f"({avail_dec:,.2f} kg) at {product['supplier_display_name']}."
                        )
                    resolved_miller_product_id = miller_match_info["miller_product_id"]
                elif res_status == "multiple_matches":
                    avail_dec = Decimal(str(miller_match_info["available_stock_kg"]))
                    if order_qty_dec > avail_dec:
                        raise ValueError(
                            f"Requested quantity ({order_qty_dec:,.2f} kg) exceeds combined available stock "
                            f"({avail_dec:,.2f} kg) across active matching batches at {product['supplier_display_name']}."
                        )
                    # Do NOT arbitrarily select one upstream batch
                    resolved_miller_product_id = None
                else:
                    # no_exact_catalog_match -> internal purchase request only; allocation verified at approval
                    resolved_miller_product_id = None

            # Generate & enforce uniqueness of approved batch number format (no arbitrary suffixes)
            batch_no = build_warehouse_batch_number(
                product_name=product["product_name"],
                warehouse_business_name=locked_business_name,
                supplier_business_name=product["supplier_display_name"],
            )
            ensure_unique_warehouse_batch_number(batch_no)

            effective_photo = saved_rel_photo if saved_rel_photo else product.get("product_image")

            # 1. Insert internal purchase request into warehouse_purchase_requests
            with connection.cursor() as cursor:
                try:
                    cursor.execute(
                        """
                        INSERT INTO warehouse_purchase_requests (
                            batch_no,
                            warehouse_profile_id,
                            requested_by_employee_id,
                            supplier_profile_id,
                            warehouse_nongrainrise_supplier_contact_id,
                            miller_product_id,
                            miller_online_order_id,
                            product_name,
                            product_description,
                            product_photo,
                            ordered_quantity,
                            expected_arrival_date,
                            status
                        ) VALUES (
                            %s, %s, %s, %s, %s, %s, NULL, %s, %s, %s, %s, %s, 'requested'
                        )
                        """,
                        [
                            batch_no,
                            int(warehouse_profile_id),
                            int(warehouse_employee_id),
                            product["supplier_profile_id"],
                            product["warehouse_nongrainrise_supplier_contact_id"],
                            resolved_miller_product_id,
                            product["product_name"],
                            clean_notes,
                            effective_photo,
                            order_qty_dec,
                            target_arrival_dt,
                        ],
                    )
                except IntegrityError as exc:
                    if "uq_warehouse_purchase_batch_no" in str(exc) or "batch_no" in str(exc):
                        raise BatchCollisionError(
                            f"Batch number '{batch_no}' was already issued during this minute due to "
                            f"matching name abbreviations. Please wait until the next minute and submit again."
                        ) from exc
                    raise

                purchase_request_id = int(cursor.lastrowid)

                # 2. Insert date requirements into warehouse_inbound_date_requirements
                cursor.execute(
                    """
                    INSERT INTO warehouse_inbound_date_requirements (
                        purchase_request_id,
                        online_order_id,
                        warehouse_profile_id,
                        set_by_employee_id,
                        adjusted_by_user_id,
                        target_arrival_date,
                        required_by_date
                    ) VALUES (
                        %s, NULL, %s, %s, NULL, %s, %s
                    )
                    """,
                    [
                        purchase_request_id,
                        int(warehouse_profile_id),
                        int(warehouse_employee_id),
                        target_arrival_dt,
                        required_by_dt,
                    ],
                )
                date_requirement_id = int(cursor.lastrowid)

                # 3. Insert exact verified forecast snapshot into
                #    warehouse_demand_forecasting_support_from_request_orders
                cursor.execute(
                    """
                    INSERT INTO warehouse_demand_forecasting_support_from_request_orders (
                        purchase_request_id,
                        online_order_id,
                        warehouse_profile_id,
                        warehouse_product_id,
                        miller_product_id,
                        generated_by_employee_id,
                        forecast_month,
                        recommended_quantity,
                        baseline_forecast_quantity,
                        climate_snapshot,
                        sales_competition_snapshot,
                        supply_competition_snapshot,
                        importation_snapshot,
                        forecast_series,
                        explanation
                    ) VALUES (
                        %s, NULL, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s
                    )
                    """,
                    [
                        purchase_request_id,
                        int(warehouse_profile_id),
                        int(product["product_id"]),
                        resolved_miller_product_id,
                        int(warehouse_employee_id),
                        auth_forecast_month_dt,
                        Decimal(str(authoritative_forecast["recommended_quantity"])).quantize(Decimal("0.01")),
                        Decimal(str(authoritative_forecast["baseline_forecast_quantity"])).quantize(Decimal("0.01")),
                        json.dumps(authoritative_forecast["climate_snapshot"], ensure_ascii=False),
                        json.dumps(authoritative_forecast["sales_competition_snapshot"], ensure_ascii=False),
                        json.dumps(authoritative_forecast["supply_competition_snapshot"], ensure_ascii=False),
                        json.dumps(authoritative_forecast["importation_snapshot"], ensure_ascii=False),
                        json.dumps(authoritative_forecast["forecast_series"], ensure_ascii=False),
                        authoritative_forecast["explanation"],
                    ],
                )
                forecast_support_id = int(cursor.lastrowid)

        return {
            "purchase_request_id": purchase_request_id,
            "date_requirement_id": date_requirement_id,
            "forecast_support_id": forecast_support_id,
            "batch_no": batch_no,
            "status": "requested",
            "warehouse_profile_id": int(warehouse_profile_id),
            "warehouse_product_id": int(product["product_id"]),
            "miller_product_id": resolved_miller_product_id,
            "miller_allocation_status": miller_match_info["resolution_status"],
            "miller_allocation_note": miller_match_info.get("allocation_note"),
            "supplier_source": product["supplier_source"],
            "supplier_display_name": product["supplier_display_name"],
            "product_name": product["product_name"],
            "ordered_quantity": float(order_qty_dec),
            "target_arrival_date": target_arrival_dt.isoformat(),
            "required_by_date": required_by_dt.isoformat(),
            "product_photo": effective_photo,
            "used_replacement_photo": bool(saved_rel_photo),
        }
    except Exception:
        _cleanup_saved_file(saved_abs_photo)
        raise

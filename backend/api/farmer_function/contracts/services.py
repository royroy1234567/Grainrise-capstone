import logging
import uuid
from decimal import Decimal
from datetime import datetime, date, timedelta
from zoneinfo import ZoneInfo

from django.db import connection, transaction
from django.utils import timezone

from .helpers import (
    generate_contract_receivable_batch_number,
    get_offer_signature_url,
    persist_image_or_signature,
    require_drawn_signature,
    resolve_signature_info,
)
from .selectors import (
    get_farmer_application_details,
    get_farmer_offer_details,
    get_farmer_contract_details,
)

logger = logging.getLogger(__name__)

MANILA_TZ = ZoneInfo("Asia/Manila")
MIN_BIDDING_DEADLINE_HOURS = 168  # 7 complete days
MIN_BIDDING_DURATION_DAYS = 7
MAX_BIDDING_DURATION_DAYS = 3650
MIN_BIDDING_DEADLINE_ERROR = (
    "Bidding deadline must be at least 7 days from the current date and time."
)
MIN_BIDDING_DURATION_ERROR = (
    "Bidding Deadline must be at least 7 calendar days after the "
    "Expected Harvest / Availability Date (11:59 PM Philippine Time)."
)
DURATION_DEADLINE_MISMATCH_ERROR = (
    "Submitted Bidding Deadline does not match Expected Harvest / Availability Date "
    "plus the selected Bidding Duration (11:59 PM Philippine Time)."
)


def parse_bidding_duration_days(raw_duration):
    """
    Validate an optional Bidding Duration in whole calendar days (minimum 7).
    Rejects decimals, booleans, negative/zero values, and non-numeric strings.
    """
    if raw_duration is None or (isinstance(raw_duration, str) and not raw_duration.strip()):
        return None

    if isinstance(raw_duration, bool):
        raise ValueError("Bidding duration must be a positive whole number of at least 7 days.")

    if isinstance(raw_duration, float):
        raise ValueError("Bidding duration must be a positive whole number (no decimals).")

    if isinstance(raw_duration, int):
        days = raw_duration
    else:
        text = str(raw_duration).strip()
        if not text.lstrip("-").isdigit() or (text.startswith("-") and len(text) == 1):
            raise ValueError(
                "Bidding duration must be a positive whole number of at least 7 days."
            )
        days = int(text)

    if days < MIN_BIDDING_DURATION_DAYS:
        raise ValueError(
            f"Bidding duration must be at least {MIN_BIDDING_DURATION_DAYS} calendar days."
        )
    if days > MAX_BIDDING_DURATION_DAYS:
        raise ValueError(
            f"Bidding duration cannot exceed {MAX_BIDDING_DURATION_DAYS} calendar days."
        )
    return days


def parse_manila_date(raw_value, *, field_name="Date", required=False):
    if raw_value is None or (isinstance(raw_value, str) and not raw_value.strip()):
        if required:
            raise ValueError(f"{field_name} is required.")
        return None

    if isinstance(raw_value, datetime):
        dt = raw_value.astimezone(MANILA_TZ) if raw_value.tzinfo else raw_value.replace(tzinfo=MANILA_TZ)
        return dt.date()
    if isinstance(raw_value, date):
        return raw_value

    text = str(raw_value).strip().split("T")[0].split(" ")[0]
    try:
        return date.fromisoformat(text)
    except ValueError as exc:
        raise ValueError(f"Please enter a valid {field_name}.") from exc


def compute_auto_bidding_deadline(availability_date, duration_days=MIN_BIDDING_DURATION_DAYS):
    """
    Established GRAINRISE contract date-to-datetime convention:
    Convert a calendar date deadline (availability_date + duration_days)
    to end-of-day Philippine Time (23:59:59 Asia/Manila).
    """
    deadline_date = availability_date + timedelta(days=duration_days)
    return datetime(
        deadline_date.year,
        deadline_date.month,
        deadline_date.day,
        23,
        59,
        59,
        tzinfo=MANILA_TZ,
    )


def parse_manila_datetime(raw_deadline):
    """
    Parse a datetime/date input into a timezone-aware Asia/Manila datetime
    without applying business threshold checks.
    """
    if raw_deadline is None or (isinstance(raw_deadline, str) and not raw_deadline.strip()):
        raise ValueError("Bidding Deadline is required.")

    if isinstance(raw_deadline, datetime):
        if raw_deadline.tzinfo is not None:
            return raw_deadline.astimezone(MANILA_TZ)
        return raw_deadline.replace(tzinfo=MANILA_TZ)

    if isinstance(raw_deadline, date):
        return datetime(
            raw_deadline.year,
            raw_deadline.month,
            raw_deadline.day,
            23,
            59,
            59,
            tzinfo=MANILA_TZ,
        )

    text = str(raw_deadline).strip()
    if not text:
        raise ValueError("Bidding Deadline is required.")

    iso_candidate = f"{text[:-1]}+00:00" if text.endswith(("Z", "z")) else text

    if len(iso_candidate) == 10:
        try:
            parsed_date = date.fromisoformat(iso_candidate)
        except ValueError as exc:
            raise ValueError("Please enter a valid Bidding Deadline.") from exc
        return datetime(
            parsed_date.year,
            parsed_date.month,
            parsed_date.day,
            23,
            59,
            59,
            tzinfo=MANILA_TZ,
        )

    try:
        parsed_dt = datetime.fromisoformat(iso_candidate)
    except ValueError as exc:
        raise ValueError("Please enter a valid Bidding Deadline.") from exc

    if parsed_dt.tzinfo is not None:
        return parsed_dt.astimezone(MANILA_TZ)
    return parsed_dt.replace(tzinfo=MANILA_TZ)


def parse_and_validate_bidding_deadline(
    raw_deadline,
    *,
    availability_date=None,
    duration_days=None,
    reference_now=None,
):
    """
    Validate a Farmer Open Bidding deadline in Asia/Manila timezone:
    1. When availability_date is supplied:
       - Minimum deadline is availability_date + 7 calendar days (NOT fixed at 7;
         any whole-day duration >= 7 calendar days is permitted, e.g. 7, 14, 21,
         30, 45, 60 days).
       - If duration_days is supplied alongside raw_deadline, verifies exact
         consistency with (availability_date + duration_days) at 11:59:59 PM
         Asia/Manila (explicit precision policy: accepts 23:59:59 or 23:59:00
         on that exact Philippine calendar date; rejects mismatches without
         silently rewriting).
       - If raw_deadline is supplied without duration_days, enforces
         submitted_date >= availability_date + 7 calendar days and the
         11:59 PM Asia/Manila convention.
    2. Always enforces the separate approved minimum of 168 full hours from
       the current Asia/Manila time.
    """
    now_manila = (
        reference_now.astimezone(MANILA_TZ)
        if reference_now is not None
        else timezone.now().astimezone(MANILA_TZ)
    ).replace(microsecond=0)

    has_raw_deadline = raw_deadline is not None and (
        not isinstance(raw_deadline, str) or bool(raw_deadline.strip())
    )

    if availability_date is not None:
        min_deadline_date = availability_date + timedelta(days=MIN_BIDDING_DURATION_DAYS)

        if duration_days is not None:
            expected_manila = compute_auto_bidding_deadline(availability_date, duration_days)
            if has_raw_deadline:
                submitted_manila = parse_manila_datetime(raw_deadline)
                matches_expected = (
                    submitted_manila.date() == expected_manila.date()
                    and submitted_manila.hour == 23
                    and submitted_manila.minute == 59
                    and submitted_manila.second in (0, 59)
                )
                if not matches_expected:
                    raise ValueError(DURATION_DEADLINE_MISMATCH_ERROR)
            deadline_manila = expected_manila
        elif has_raw_deadline:
            submitted_manila = parse_manila_datetime(raw_deadline)
            if submitted_manila.date() < min_deadline_date:
                raise ValueError(MIN_BIDDING_DURATION_ERROR)
            if not (
                submitted_manila.hour == 23
                and submitted_manila.minute == 59
                and submitted_manila.second in (0, 59)
            ):
                raise ValueError(
                    "Bidding Deadline must follow the 11:59 PM Philippine Time convention."
                )
            deadline_manila = datetime(
                submitted_manila.year,
                submitted_manila.month,
                submitted_manila.day,
                23,
                59,
                59,
                tzinfo=MANILA_TZ,
            )
        else:
            raise ValueError("Bidding Deadline is required.")
    else:
        deadline_manila = parse_manila_datetime(raw_deadline)

    min_allowed = now_manila + timedelta(hours=MIN_BIDDING_DEADLINE_HOURS)

    if deadline_manila < min_allowed:
        raise ValueError(MIN_BIDDING_DEADLINE_ERROR)

    return deadline_manila


# ============================================================
# 1. CANCEL APPLICATION
# ============================================================

def cancel_farmer_application(farm_profile_id, application_id, cancellation_reason, cancellation_remarks=None):
    reason = str(cancellation_reason or "").strip()
    if not reason:
        raise ValueError("A nonempty cancellation reason is required.")

    remarks = str(cancellation_remarks or "").strip()
    full_reason = f"{reason}: {remarks}" if remarks else reason

    try:
        app_id_int = int(application_id)
    except (TypeError, ValueError):
        raise ValueError("Invalid Application ID.")

    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT
                    application_id,
                    application_status,
                    farm_product_id,
                    committed_quantity_kg
                FROM existing_grainrise_farmer_contract_applications
                WHERE application_id = %s
                  AND farm_profile_id = %s
                FOR UPDATE
                """,
                [app_id_int, farm_profile_id],
            )
            row = cursor.fetchone()
            if not row:
                raise ValueError("Contract application not found or does not belong to your account.")

            app_id, current_status, product_id, committed_qty = row
            status_clean = str(current_status or "").strip().lower()

            if status_clean in ("cancelled", "declined"):
                raise ValueError(f"Application is already {current_status} and cannot be cancelled.")

            if status_clean == "approved":
                raise ValueError("Application has already been approved and converted to a contract. Please use Void Request if applicable.")

            if status_clean not in ("pending", "under review", "under_review"):
                raise ValueError(f"Application cannot be cancelled in its current state ({current_status}).")

            # Update application record
            cursor.execute(
                """
                UPDATE existing_grainrise_farmer_contract_applications
                SET application_status = 'Cancelled',
                    cancellation_reason = %s,
                    cancelled_at = CURRENT_TIMESTAMP,
                    updated_at = CURRENT_TIMESTAMP
                WHERE application_id = %s
                """,
                [full_reason, app_id],
            )

            # Release reserved inventory commitment
            cursor.execute(
                """
                UPDATE existing_grainrise_farmer_inventory_commitments
                SET commitment_status = 'Released',
                    released_quantity_kg = committed_quantity_kg,
                    updated_at = CURRENT_TIMESTAMP
                WHERE application_id = %s
                  AND commitment_status = 'Active'
                """,
                [app_id],
            )

    logger.info("Successfully cancelled application %s for farm_profile %s", app_id_int, farm_profile_id)
    return get_farmer_application_details(farm_profile_id, app_id_int)


# ============================================================
# 2. SUBMIT APPLICATION
# ============================================================

def submit_farmer_application(farm_profile_id, data):
    opportunity_id = data.get("opportunity_id") or data.get("posting_id")
    farm_product_id = data.get("farm_product_id")
    quantity = data.get("quantity_to_commit_kg") or data.get("committed_quantity_kg")
    price = data.get("proposed_selling_price_per_kg") or data.get("offered_price_per_kg")
    avail_date = data.get("expected_availability_date")
    notes = str(data.get("additional_notes") or data.get("remarks") or data.get("additional_notes_to_miller") or "").strip()
    signature = str(data.get("farmer_signature") or data.get("farmer_signature_path") or "").strip()

    if not opportunity_id:
        raise ValueError("Opportunity ID is required.")
    if not farm_product_id:
        raise ValueError("Please select a farm product.")
    signature = require_drawn_signature(signature, label="Farmer electronic signature")
    try:
        qty_dec = Decimal(str(quantity))
        if qty_dec <= 0:
            raise ValueError("Committed quantity must be greater than zero.")
    except Exception:
        raise ValueError("Invalid committed quantity.")

    with transaction.atomic():
        with connection.cursor() as cursor:
            # Check Opportunity eligibility
            cursor.execute(
                """
                SELECT opportunity_id, opportunity_code, opportunity_status,
                       required_quantity_kg, buying_price_per_kg,
                       partial_quantity_allowed, price_negotiation_allowed,
                       application_deadline
                FROM existing_grainrise_farmer_contract_opportunities
                WHERE opportunity_id = %s
                FOR UPDATE
                """,
                [opportunity_id],
            )
            opp_row = cursor.fetchone()
            if not opp_row:
                raise ValueError("Purchasing opportunity not found.")
            if opp_row[2] != "open":
                raise ValueError(f"This opportunity is {opp_row[2]} and no longer open for applications.")

            app_deadline = opp_row[7]
            if app_deadline:
                if isinstance(app_deadline, datetime):
                    deadline_dt = app_deadline
                elif isinstance(app_deadline, date):
                    deadline_dt = datetime.combine(app_deadline, datetime.max.time())
                else:
                    try:
                        deadline_dt = datetime.fromisoformat(str(app_deadline))
                    except Exception:
                        deadline_dt = None
                if deadline_dt and deadline_dt < datetime.now():
                    raise ValueError("The application deadline for this procurement opportunity has passed.")

            req_qty = Decimal(str(opp_row[3]))
            opp_price = Decimal(str(opp_row[4]))
            partial_allowed = bool(opp_row[5])
            price_allowed = bool(opp_row[6])

            if not partial_allowed and qty_dec < req_qty:
                raise ValueError(f"Partial quantity is not allowed. Full requirement is {req_qty} kg.")

            # Validate Farmer Product ownership and available stock
            cursor.execute(
                """
                SELECT farm_product_id, stock_quantity_kg, product_status
                FROM existing_grainrise_farmer_products
                WHERE farm_product_id = %s AND farm_profile_id = %s
                FOR UPDATE
                """,
                [farm_product_id, farm_profile_id],
            )
            prod_row = cursor.fetchone()
            if not prod_row:
                raise ValueError("Selected product was not found or does not belong to your farm.")
            if prod_row[2] != "active":
                raise ValueError("Selected product is not currently active.")

            stock_qty = Decimal(str(prod_row[1]))

            # Check existing active commitments
            cursor.execute(
                """
                SELECT COALESCE(SUM(committed_quantity_kg - released_quantity_kg), 0)
                FROM existing_grainrise_farmer_inventory_commitments
                WHERE farm_product_id = %s AND commitment_status = 'Active'
                """,
                [farm_product_id],
            )
            committed_sum = Decimal(str(cursor.fetchone()[0]))
            avail_stock = stock_qty - committed_sum

            if qty_dec > avail_stock:
                raise ValueError(f"Committed quantity ({qty_dec} kg) exceeds available uncommitted stock ({avail_stock} kg).")

            # Check duplicate active applications to same opportunity
            cursor.execute(
                """
                SELECT application_id
                FROM existing_grainrise_farmer_contract_applications
                WHERE farm_profile_id = %s AND opportunity_id = %s
                  AND application_status IN ('Pending', 'Under Review', 'Approved')
                LIMIT 1
                """,
                [farm_profile_id, opportunity_id],
            )
            if cursor.fetchone():
                raise ValueError("You already have an active application submitted for this opportunity.")

            # Insert application
            app_code = f"APP-{date.today().year}-{uuid.uuid4().hex[:6].upper()}"
            final_price = Decimal(str(price)) if (price and price_allowed) else opp_price
            date_val = str(avail_date or date.today().isoformat()).split("T")[0]
            stored_sig = (
                persist_image_or_signature(
                    signature,
                    subfolder="contract_signatures/farmer",
                    owner_id=farm_profile_id,
                )
                if signature
                else None
            )

            cursor.execute(
                """
                INSERT INTO existing_grainrise_farmer_contract_applications (
                    farm_profile_id, opportunity_id, farm_product_id, application_code,
                    committed_quantity_kg, proposed_selling_price_per_kg,
                    expected_availability_date, application_status,
                    additional_notes, farmer_signature, farmer_signed_at
                ) VALUES (
                    %s, %s, %s, %s,
                    %s, %s,
                    %s, 'Pending',
                    %s, %s, %s
                )
                """,
                [
                    farm_profile_id, opportunity_id, farm_product_id, app_code,
                    qty_dec, final_price,
                    date_val,
                    notes, stored_sig, datetime.now() if stored_sig else None
                ],
            )
            app_id = cursor.lastrowid

            # Insert reservation commitment
            cursor.execute(
                """
                INSERT INTO existing_grainrise_farmer_inventory_commitments (
                    farm_profile_id, farm_product_id, application_id,
                    committed_quantity_kg, commitment_status
                ) VALUES (
                    %s, %s, %s,
                    %s, 'Active'
                )
                """,
                [farm_profile_id, farm_product_id, app_id, qty_dec],
            )

    logger.info("Created application %s for farm %s", app_id, farm_profile_id)
    return get_farmer_application_details(farm_profile_id, app_id)


# ============================================================
# 3. CREATE OPEN BIDDING
# ============================================================

def create_farmer_bidding(farm_profile_id, data):
    farm_product_id = data.get("farm_product_id")
    quantity = data.get("quantity_open_for_bidding_kg") or data.get("quantity_open_kg")
    min_price = data.get("minimum_acceptable_price_per_kg") or data.get("minimum_price_per_kg")
    expected_availability_raw = data.get("expected_availability_date")
    duration_days_raw = data.get("bidding_duration_days")
    deadline = data.get("bidding_deadline") or data.get("bidding_deadline_at")
    fulfillment_date = data.get("preferred_fulfillment_date") or data.get("proposed_fulfillment_date")
    raw_fulfillment_method = str(data.get("fulfillment_method") or "Buyer Pickup").strip()
    fulfillment_method_map = {
        "buyer_pickup": "Buyer Pickup",
        "buyer pickup": "Buyer Pickup",
        "farmer_delivery": "Farmer Delivery",
        "farmer delivery": "Farmer Delivery",
    }
    fulfillment_method = fulfillment_method_map.get(raw_fulfillment_method.lower())
    if not fulfillment_method:
        raise ValueError("Fulfillment method must be Buyer Pickup or Farmer Delivery.")

    terms = str(data.get("additional_terms") or "").strip()
    notes = str(data.get("notes_to_buyers") or data.get("notes_to_millers") or "").strip()

    if not farm_product_id:
        raise ValueError("Please select a farm product for bidding.")
    try:
        qty_clean = str(quantity).replace(",", "").strip() if quantity is not None else ""
        qty_dec = Decimal(qty_clean)
        if qty_dec <= 0:
            raise ValueError("Bidding quantity must be greater than zero.")
    except ValueError:
        raise
    except Exception:
        raise ValueError("Invalid bidding quantity.")

    min_price_dec = None
    if min_price not in (None, ""):
        try:
            price_clean = str(min_price).replace(",", "").strip()
            min_price_dec = Decimal(price_clean)
            if min_price_dec <= 0:
                raise ValueError("Minimum Acceptable Price must be greater than zero.")
        except ValueError:
            raise
        except Exception:
            raise ValueError("Invalid minimum acceptable price.")

    now_manila = timezone.now().astimezone(MANILA_TZ).replace(microsecond=0)
    today_manila = now_manila.date()

    # Validate Bidding Duration (optional; minimum 7 whole calendar days)
    duration_days = parse_bidding_duration_days(duration_days_raw)

    # Validate Expected Harvest / Availability Date in Asia/Manila
    availability_date = parse_manila_date(
        expected_availability_raw,
        field_name="Expected Harvest / Availability Date",
        required=False,
    )
    if availability_date is not None and availability_date < today_manila:
        raise ValueError("Expected Harvest / Availability Date cannot be in the past.")

    # Enforce minimum 7 calendar days after availability_date (supporting any duration >= 7
    # at 11:59:59 PM Asia/Manila) AND minimum 168 full hours from current Asia/Manila time.
    deadline_manila = parse_and_validate_bidding_deadline(
        deadline,
        availability_date=availability_date,
        duration_days=duration_days,
        reference_now=now_manila,
    )
    dl_val = deadline_manila.strftime("%Y-%m-%d %H:%M:%S")

    # Validate Preferred Fulfillment Date: never in the past, and on or after
    # the calculated Bidding Deadline's Philippine calendar date.
    if fulfillment_date not in (None, ""):
        parsed_ful_date = parse_manila_date(
            fulfillment_date,
            field_name="Preferred Fulfillment Date",
            required=True,
        )
        if parsed_ful_date < today_manila:
            raise ValueError("Preferred Fulfillment Date cannot be in the past.")
        if parsed_ful_date < deadline_manila.date():
            raise ValueError(
                "Preferred Fulfillment Date must be on or after the Bidding Deadline date."
            )
        if availability_date is not None and parsed_ful_date < availability_date:
            raise ValueError(
                "Expected Availability Date cannot be later than the Preferred Fulfillment Date."
            )
        ful_date_val = parsed_ful_date.isoformat()
    else:
        ful_date_val = deadline_manila.date().isoformat()

    with transaction.atomic():
        with connection.cursor() as cursor:
            # Check product ownership, status, own-farm eligibility, harvest date, and stock
            cursor.execute(
                """
                SELECT
                    farm_product_id,
                    stock_quantity_kg,
                    product_status,
                    source_type,
                    harvest_acquisition_date
                FROM existing_grainrise_farmer_products
                WHERE farm_product_id = %s AND farm_profile_id = %s
                FOR UPDATE
                """,
                [farm_product_id, farm_profile_id],
            )
            prod_row = cursor.fetchone()
            if not prod_row:
                raise ValueError("Selected product not found or does not belong to your farm.")
            if str(prod_row[2] or "").strip().lower() != "active":
                raise ValueError("Selected product is not currently active.")
            normalized_source = str(prod_row[3] or "").strip().lower().replace(" ", "_")
            if normalized_source and normalized_source != "own_farm":
                raise ValueError("Only own-farm Inventory products are eligible for Open Bidding.")

            product_harvest_date = prod_row[4]
            if (
                availability_date is not None
                and isinstance(product_harvest_date, date)
                and product_harvest_date > today_manila
                and availability_date < product_harvest_date
            ):
                raise ValueError(
                    "Expected Harvest / Availability Date cannot be earlier than the product's scheduled harvest date."
                )

            stock_qty = Decimal(str(prod_row[1]))

            cursor.execute(
                """
                SELECT COALESCE(SUM(GREATEST(committed_quantity_kg - released_quantity_kg, 0)), 0)
                FROM existing_grainrise_farmer_inventory_commitments
                WHERE farm_product_id = %s AND commitment_status = 'Active'
                """,
                [farm_product_id],
            )
            committed_sum = Decimal(str(cursor.fetchone()[0]))
            avail_stock = max(Decimal("0"), stock_qty - committed_sum)

            if avail_stock <= 0:
                raise ValueError("Selected product has no available uncommitted stock for Open Bidding.")
            if qty_dec > avail_stock:
                raise ValueError(f"Open bidding quantity ({qty_dec} kg) exceeds available uncommitted stock ({avail_stock} kg).")

            bid_code = f"BID-{timezone.now().astimezone(MANILA_TZ).year}-{uuid.uuid4().hex[:6].upper()}"

            cursor.execute(
                """
                INSERT INTO existing_grainrise_farmer_open_biddings (
                    farm_profile_id, farm_product_id, bidding_code,
                    quantity_open_kg, minimum_price_per_kg,
                    bidding_start_at, bidding_deadline_at,
                    fulfillment_method, preferred_fulfillment_date,
                    additional_terms, notes_to_buyers,
                    bidding_status
                ) VALUES (
                    %s, %s, %s,
                    %s, %s,
                    CURRENT_TIMESTAMP, %s,
                    %s, %s,
                    %s, %s,
                    'open'
                )
                """,
                [
                    farm_profile_id, farm_product_id, bid_code,
                    qty_dec, min_price_dec,
                    dl_val,
                    fulfillment_method, ful_date_val,
                    terms, notes
                ],
            )
            bid_id = cursor.lastrowid

            # Create inventory commitment
            cursor.execute(
                """
                INSERT INTO existing_grainrise_farmer_inventory_commitments (
                    farm_profile_id, farm_product_id, bidding_id,
                    committed_quantity_kg, commitment_status
                ) VALUES (
                    %s, %s, %s,
                    %s, 'Active'
                )
                """,
                [farm_profile_id, farm_product_id, bid_id, qty_dec],
            )

    logger.info("Created open bidding %s for farm %s", bid_id, farm_profile_id)
    return {"bidding_id": bid_id, "bidding_code": bid_code}


# ============================================================
# 4. ACCEPT / DECLINE BIDDING OFFER
# ============================================================

def accept_bidding_offer(farm_profile_id, offer_id, signature=None):
    try:
        offer_id_int = int(offer_id)
    except (TypeError, ValueError):
        raise ValueError("Invalid Offer ID.")

    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT
                    o.bidding_offer_id, o.bidding_id, o.supplier_profile_id,
                    o.offered_quantity_kg, o.offered_price_per_kg,
                    o.proposed_fulfillment_date, o.fulfillment_method,
                    o.proposed_terms, o.offer_status, o.updated_at, o.created_at,
                    b.quantity_open_kg, b.bidding_status, b.bidding_deadline_at, b.farm_product_id,
                    sp.business_name,
                    sp.street_address AS sp_street, sp.barangay AS sp_barangay,
                    sp.municipality AS sp_municipality, sp.province AS sp_province,
                    sp.postal_code AS sp_postal,
                    f.street_address AS farm_street, f.municipality AS farm_municipality,
                    f.province AS farm_province, f.postal_code AS farm_postal,
                    fu.barangay AS farm_barangay
                FROM existing_grainrise_farmer_bidding_offers o
                INNER JOIN existing_grainrise_farmer_open_biddings b ON b.bidding_id = o.bidding_id
                INNER JOIN supplier_profiles sp ON sp.supplier_profile_id = o.supplier_profile_id
                INNER JOIN farm_profile f ON f.farm_profile_id = b.farm_profile_id
                LEFT JOIN users fu ON fu.user_id = f.user_id
                WHERE o.bidding_offer_id = %s
                  AND b.farm_profile_id = %s
                FOR UPDATE
                """,
                [offer_id_int, farm_profile_id],
            )
            row = cursor.fetchone()
            if not row:
                raise ValueError("Bidding offer not found or unauthorized.")

            (
                b_offer_id, bidding_id, supplier_id,
                offered_qty, offered_price,
                ful_date, ful_method, proposed_terms, offer_status,
                offer_updated_at, offer_created_at,
                open_qty, bidding_status, bidding_deadline_at, farm_product_id,
                business_name,
                sp_street, sp_barangay, sp_municipality, sp_province, sp_postal,
                farm_street, farm_municipality, farm_province, farm_postal, farm_barangay,
            ) = row

            if offer_status != "Pending":
                raise ValueError(f"Offer cannot be accepted because its status is already '{offer_status}'.")
            if str(bidding_status or "").strip().lower() != "open":
                raise ValueError(f"Bidding is already '{bidding_status}'.")

            if bidding_deadline_at is not None:
                dl_manila = (
                    bidding_deadline_at.astimezone(MANILA_TZ)
                    if getattr(bidding_deadline_at, "tzinfo", None)
                    else bidding_deadline_at.replace(tzinfo=MANILA_TZ)
                )
                if dl_manila <= timezone.now().astimezone(MANILA_TZ):
                    raise ValueError("Cannot accept offer because the bidding deadline has already expired.")

            # Ensure bidding has not already been awarded to another offer
            cursor.execute(
                """
                SELECT COUNT(*), COALESCE(SUM(offered_quantity_kg), 0)
                FROM existing_grainrise_farmer_bidding_offers
                WHERE bidding_id = %s AND offer_status = 'Accepted'
                """,
                [bidding_id],
            )
            accepted_count, already_accepted_raw = cursor.fetchone()
            if int(accepted_count or 0) > 0:
                raise ValueError("This bidding has already been awarded to an accepted offer.")

            already_accepted = Decimal(str(already_accepted_raw or 0))
            remaining_qty = Decimal(str(open_qty)) - already_accepted
            offered_qty_dec = Decimal(str(offered_qty))

            if offered_qty_dec > remaining_qty:
                raise ValueError(
                    f"Cannot accept offer of {offered_qty_dec} kg. "
                    f"Only {remaining_qty} kg remaining for this bidding."
                )

            # Update Offer Status to Accepted
            cursor.execute(
                """
                UPDATE existing_grainrise_farmer_bidding_offers
                SET offer_status = 'Accepted',
                    responded_at = CURRENT_TIMESTAMP,
                    updated_at = CURRENT_TIMESTAMP
                WHERE bidding_offer_id = %s
                """,
                [b_offer_id],
            )

            # Create Contract — preserve authentic drawn signatures only (never fabricate text names)
            contract_code = f"CTR-{date.today().year}-{uuid.uuid4().hex[:6].upper()}"
            offered_price_dec = Decimal(str(offered_price))
            valid_farmer_sig = require_drawn_signature(
                signature, label="Farmer electronic signature"
            )
            sig_text = persist_image_or_signature(
                valid_farmer_sig,
                subfolder="contract_signatures/farmer",
                owner_id=farm_profile_id,
            )
            miller_sig = get_offer_signature_url(b_offer_id)
            miller_signed_at = (
                (offer_updated_at or offer_created_at or timezone.now())
                if miller_sig
                else None
            )

            normalized_method = str(ful_method or "Buyer Pickup").strip()
            if normalized_method.lower() in ("farmer_delivery", "farmer delivery"):
                normalized_method = "Farmer Delivery"
                loc_parts = [sp_street, sp_barangay, sp_municipality, sp_province, sp_postal]
            else:
                normalized_method = "Buyer Pickup"
                loc_parts = [farm_street, farm_barangay, farm_municipality, farm_province, farm_postal]
            fulfillment_location = ", ".join(str(p).strip() for p in loc_parts if p and str(p).strip()) or None

            cursor.execute(
                """
                INSERT INTO existing_grainrise_farmer_contracts (
                    farm_profile_id, supplier_profile_id, farm_product_id,
                    contract_code, contract_source, bidding_offer_id,
                    contracted_quantity_kg, agreed_price_per_kg,
                    contract_start_date, fulfillment_date, fulfillment_method,
                    fulfillment_location, agreed_terms,
                    farmer_signature, farmer_signed_at,
                    miller_signature, miller_signed_at,
                    contract_status
                ) VALUES (
                    %s, %s, %s,
                    %s, 'Bidding Offer', %s,
                    %s, %s,
                    CURRENT_DATE, %s, %s,
                    %s, %s,
                    %s, CURRENT_TIMESTAMP,
                    %s, %s,
                    'Active'
                )
                """,
                [
                    farm_profile_id, supplier_id, farm_product_id,
                    contract_code, b_offer_id,
                    offered_qty_dec, offered_price_dec,
                    ful_date, normalized_method,
                    fulfillment_location,
                    proposed_terms or "Standard GrainRise Bidding Acceptance terms",
                    sig_text,
                    miller_sig, miller_signed_at,
                ],
            )
            contract_id = cursor.lastrowid

            # Release bidding commitment and transfer accepted quantity to contract commitment
            # so Farmer reserved inventory is never double-counted.
            cursor.execute(
                """
                UPDATE existing_grainrise_farmer_inventory_commitments
                SET commitment_status = 'Released',
                    released_quantity_kg = committed_quantity_kg,
                    updated_at = CURRENT_TIMESTAMP
                WHERE bidding_id = %s
                  AND commitment_status = 'Active'
                """,
                [bidding_id],
            )

            cursor.execute(
                """
                INSERT INTO existing_grainrise_farmer_inventory_commitments (
                    farm_profile_id, farm_product_id, contract_id,
                    committed_quantity_kg, commitment_status
                ) VALUES (
                    %s, %s, %s,
                    %s, 'Active'
                )
                """,
                [farm_profile_id, farm_product_id, contract_id, offered_qty_dec],
            )

            # Atomically close the Open Bidding as an offer was accepted
            cursor.execute(
                """
                UPDATE existing_grainrise_farmer_open_biddings
                SET bidding_status = 'closed', updated_at = CURRENT_TIMESTAMP
                WHERE bidding_id = %s
                """,
                [bidding_id],
            )

            # Notify Miller Procurement
            try:
                cursor.execute(
                    """
                    INSERT INTO miller_employee_notifications (
                        supplier_profile_id, employee_type, notification_title,
                        notification_content, action_url, status, seen_by_employee_id, seen_at
                    ) VALUES (%s, 'procurement', %s, %s, %s, 'unseen', NULL, NULL)
                    """,
                    [
                        supplier_id,
                        "Bidding Offer Accepted",
                        f"Your offer for bidding #{bidding_id} was accepted by the Farmer. Contract {contract_code} has been created.",
                        "/miller-manager/contracts?tab=contracts",
                    ],
                )
            except Exception as exc:
                logger.warning("Could not insert miller notification for accepted offer: %s", exc)

    logger.info("Accepted offer %s -> Created contract %s", offer_id_int, contract_id)
    return get_farmer_contract_details(farm_profile_id, contract_id)


def decline_bidding_offer(farm_profile_id, offer_id, reason=None):
    try:
        offer_id_int = int(offer_id)
    except (TypeError, ValueError):
        raise ValueError("Invalid Offer ID.")

    clean_reason = str(reason or "").strip()
    if not clean_reason:
        raise ValueError("A reason for rejection is required.")

    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT o.bidding_offer_id, o.offer_status, o.supplier_profile_id,
                       b.bidding_id, b.bidding_code
                FROM existing_grainrise_farmer_bidding_offers o
                INNER JOIN existing_grainrise_farmer_open_biddings b ON b.bidding_id = o.bidding_id
                WHERE o.bidding_offer_id = %s AND b.farm_profile_id = %s
                FOR UPDATE
                """,
                [offer_id_int, farm_profile_id],
            )
            row = cursor.fetchone()
            if not row:
                raise ValueError("Offer not found or unauthorized.")
            if row[1] != "Pending":
                raise ValueError(f"Offer is already '{row[1]}' and cannot be declined.")

            supplier_profile_id = row[2]
            bidding_code = row[4] or str(row[3])

            cursor.execute(
                """
                UPDATE existing_grainrise_farmer_bidding_offers
                SET offer_status = 'Declined',
                    withdrawal_reason = %s,
                    withdrawn_at = CURRENT_TIMESTAMP,
                    responded_at = CURRENT_TIMESTAMP,
                    updated_at = CURRENT_TIMESTAMP
                WHERE bidding_offer_id = %s
                """,
                [clean_reason, offer_id_int],
            )

            # Notify the Miller Procurement
            try:
                cursor.execute(
                    """
                    INSERT INTO miller_employee_notifications (
                        supplier_profile_id, employee_type, notification_title,
                        notification_content, action_url, status, seen_by_employee_id, seen_at
                    ) VALUES (%s, 'procurement', %s, %s, %s, 'unseen', NULL, NULL)
                    """,
                    [
                        supplier_profile_id,
                        "Bidding Offer Declined",
                        f"Your offer for bidding #{bidding_code} was declined by the Farmer. Reason: {clean_reason}",
                        "/miller-manager/contracts?tab=bidding",
                    ],
                )
            except Exception as exc:
                logger.warning("Could not insert miller notification for declined offer: %s", exc)

    return get_farmer_offer_details(farm_profile_id, offer_id_int)


# ============================================================
# 5. VOID REQUEST CONTRACT
# ============================================================

def request_void_contract(farm_profile_id, contract_id, void_reason, remarks=None):
    reason = str(void_reason or "").strip()
    if not reason:
        raise ValueError("A nonempty void request reason is required.")

    full_reason = f"{reason}: {remarks}" if remarks else reason

    try:
        cid_int = int(contract_id)
    except (TypeError, ValueError):
        raise ValueError("Invalid Contract ID.")

    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT contract_id, contract_status
                FROM existing_grainrise_farmer_contracts
                WHERE contract_id = %s AND farm_profile_id = %s
                FOR UPDATE
                """,
                [cid_int, farm_profile_id],
            )
            row = cursor.fetchone()
            if not row:
                raise ValueError("Contract not found or unauthorized.")
            if row[1] != "Active":
                raise ValueError(f"Contract cannot be voided in '{row[1]}' state.")

            cursor.execute(
                """
                UPDATE existing_grainrise_farmer_contracts
                SET contract_status = 'Void Requested',
                    void_reason = %s,
                    updated_at = CURRENT_TIMESTAMP
                WHERE contract_id = %s
                """,
                [full_reason, cid_int],
            )

    return get_farmer_contract_details(farm_profile_id, cid_int)


def sign_contract(farm_profile_id, contract_id, signature):
    sig = require_drawn_signature(signature, label="Farmer electronic signature")

    try:
        cid_int = int(contract_id)
    except (TypeError, ValueError):
        raise ValueError("Invalid Contract ID.")

    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT contract_id, contract_status, farmer_signature, farmer_signed_at
                FROM existing_grainrise_farmer_contracts
                WHERE contract_id = %s AND farm_profile_id = %s
                FOR UPDATE
                """,
                [cid_int, farm_profile_id],
            )
            row = cursor.fetchone()
            if not row:
                raise ValueError("Contract was not found or does not belong to your farm.")

            if str(row[1] or "").strip().lower() not in {"active", "void requested", "void_requested"}:
                raise ValueError("This contract is closed and can no longer be signed.")

            existing_sig_info = resolve_signature_info(row[2], row[3])
            if existing_sig_info["status"] == "signed":
                raise ValueError("This contract has already been signed by the Farmer.")

            stored_sig = persist_image_or_signature(
                sig,
                subfolder="contract_signatures/farmer",
                owner_id=farm_profile_id,
            )

            cursor.execute(
                """
                UPDATE existing_grainrise_farmer_contracts
                SET farmer_signature = %s,
                    farmer_signed_at = CURRENT_TIMESTAMP,
                    updated_at = CURRENT_TIMESTAMP
                WHERE contract_id = %s AND farm_profile_id = %s
                """,
                [stored_sig, cid_int, farm_profile_id],
            )

    return get_farmer_contract_details(farm_profile_id, cid_int)


def complete_contract(farm_profile_id, contract_id):
    """
    Authoritative Farmer contract completion service.

    CRITICAL BUSINESS RULE:
    When the Farmer confirms "Mark as Completed" for an eligible Active contract,
    automatically transfer that completed contract to Miller Procurement > Receivables
    (`inbound_order` with status='farmer_confirmed') inside ONE atomic transaction.
    No additional Miller Manager confirmation is required.
    Goods are NOT automatically marked as physically received.
    """
    try:
        cid_int = int(contract_id)
    except (TypeError, ValueError):
        raise ValueError("Invalid Contract ID.")

    receivable_info = None

    with transaction.atomic():
        with connection.cursor() as cursor:
            # 1. Lock contract and validate Farmer, Miller, Branch, and Product ownership/state
            cursor.execute(
                """
                SELECT
                    c.contract_id,
                    c.contract_code,
                    c.contract_status,
                    c.farm_profile_id,
                    c.supplier_profile_id,
                    c.farm_product_id,
                    c.contracted_quantity_kg,
                    c.agreed_price_per_kg,
                    c.fulfillment_date,
                    c.agreed_terms,
                    -- Farmer & Farm
                    f.farm_lot_name,
                    CONCAT_WS(' ', NULLIF(TRIM(fu.first_name), ''), NULLIF(TRIM(fu.last_name), '')) AS farmer_name,
                    fu.user_role AS farmer_role,
                    fu.status AS farmer_status,
                    -- Receiving Miller Branch
                    sp.business_name AS branch_name,
                    mu.user_role AS miller_role,
                    mu.status AS miller_status,
                    -- Farmer Inventory Product
                    fp.product_type,
                    fp.rice_variety,
                    fp.product_grade,
                    fp.product_description,
                    fp.product_image
                FROM existing_grainrise_farmer_contracts c
                INNER JOIN farm_profile f ON f.farm_profile_id = c.farm_profile_id
                INNER JOIN users fu ON fu.user_id = f.user_id
                INNER JOIN supplier_profiles sp ON sp.supplier_profile_id = c.supplier_profile_id
                INNER JOIN users mu ON mu.user_id = sp.user_id
                LEFT JOIN existing_grainrise_farmer_products fp ON fp.farm_product_id = c.farm_product_id
                WHERE c.contract_id = %s
                  AND c.farm_profile_id = %s
                FOR UPDATE
                """,
                [cid_int, farm_profile_id],
            )
            row = cursor.fetchone()
            if not row:
                raise ValueError("Contract not found or does not belong to your account.")

            (
                c_id,
                contract_code,
                status,
                c_farm_profile_id,
                supplier_profile_id,
                product_id,
                contracted_qty,
                agreed_price,
                fulfillment_date,
                agreed_terms,
                farm_lot_name,
                farmer_name,
                farmer_role,
                farmer_status,
                branch_name,
                miller_role,
                miller_status,
                product_type,
                rice_variety,
                product_grade,
                product_description,
                product_image,
            ) = row

            status_clean = str(status or "").strip().lower()
            if status_clean == "completed":
                raise ValueError("Contract is already marked as Completed.")
            if status_clean != "active":
                raise ValueError(
                    f"Contract cannot be marked as completed in its current state ({status})."
                )

            if str(farmer_role or "").strip().lower() != "farmer" or str(farmer_status or "").strip().lower() != "active":
                raise ValueError("Authenticated Farmer account is not active.")

            if not supplier_profile_id or not str(branch_name or "").strip():
                raise ValueError("Receiving Miller branch is invalid or missing for this contract.")

            if str(miller_role or "").strip().lower() != "miller_manager":
                raise ValueError("Contract counterparty is not a valid Miller Manager branch.")

            contracted_qty_dec = Decimal(str(contracted_qty or 0)).quantize(Decimal("0.01"))
            agreed_price_dec = Decimal(str(agreed_price or 0)).quantize(Decimal("0.01"))

            if contracted_qty_dec <= Decimal("0.00"):
                raise ValueError("Contracted quantity must be greater than zero.")
            if agreed_price_dec <= Decimal("0.00"):
                raise ValueError("Agreed price per kg must be greater than zero.")
            if not product_id:
                raise ValueError("Contract is missing a linked Farmer inventory product.")

            # 2. Lock linked Farmer inventory product and verify sufficient physical stock before completing
            cursor.execute(
                """
                SELECT farm_product_id, stock_quantity_kg
                FROM existing_grainrise_farmer_products
                WHERE farm_product_id = %s
                  AND farm_profile_id = %s
                FOR UPDATE
                """,
                [product_id, c_farm_profile_id],
            )
            prod_stock_row = cursor.fetchone()
            if not prod_stock_row:
                raise ValueError("Linked Farmer inventory product was not found for this contract.")

            current_stock_dec = Decimal(str(prod_stock_row[1] or 0))
            if current_stock_dec < contracted_qty_dec:
                raise ValueError(
                    f"Insufficient inventory stock ({current_stock_dec:,.2f} kg available) "
                    f"to complete contracted quantity ({contracted_qty_dec:,.2f} kg)."
                )

            # 3. Atomically transition contract_status from 'Active' -> 'Completed'
            cursor.execute(
                """
                UPDATE existing_grainrise_farmer_contracts
                SET contract_status = 'Completed',
                    updated_at = CURRENT_TIMESTAMP
                WHERE contract_id = %s
                  AND farm_profile_id = %s
                  AND contract_status = 'Active'
                """,
                [cid_int, farm_profile_id],
            )
            if cursor.rowcount != 1:
                raise ValueError("Contract could not be completed because its status has changed.")

            # 4. Fulfill active inventory commitment & deduct contracted quantity exactly once
            cursor.execute(
                """
                UPDATE existing_grainrise_farmer_inventory_commitments
                SET commitment_status = 'Fulfilled',
                    updated_at = CURRENT_TIMESTAMP
                WHERE contract_id = %s
                  AND commitment_status = 'Active'
                """,
                [cid_int],
            )

            cursor.execute(
                """
                UPDATE existing_grainrise_farmer_products
                SET stock_quantity_kg = stock_quantity_kg - %s,
                    updated_at = CURRENT_TIMESTAMP
                WHERE farm_product_id = %s
                  AND farm_profile_id = %s
                  AND stock_quantity_kg >= %s
                """,
                [contracted_qty_dec, product_id, c_farm_profile_id, contracted_qty_dec],
            )
            if cursor.rowcount != 1:
                raise ValueError("Unable to deduct contracted quantity from Farmer inventory.")

            updated_stock_dec = (current_stock_dec - contracted_qty_dec).quantize(Decimal("0.01"))

            # 4. Duplicate-prevention check before creating Procurement Receivable
            contract_marker = f"[Contract: {contract_code}]"
            cursor.execute(
                """
                SELECT inbound_order_id, batch_no
                FROM inbound_order
                WHERE supplier_profile_id = %s
                  AND farm_profile_id = %s
                  AND farmer_terms LIKE %s
                LIMIT 1
                """,
                [supplier_profile_id, c_farm_profile_id, f"%{contract_marker}%"],
            )
            existing_receivable = cursor.fetchone()

            if existing_receivable:
                receivable_info = {
                    "inbound_order_id": existing_receivable[0],
                    "batch_no": existing_receivable[1],
                    "status": "farmer_confirmed",
                }
            else:
                completed_now = timezone.localtime(timezone.now())
                batch_no = generate_contract_receivable_batch_number(
                    cursor,
                    farmer_name=farmer_name or farm_lot_name or "Farmer",
                    farm_name=farm_lot_name or farmer_name or "Farm",
                    branch_name=branch_name,
                    completed_at=completed_now,
                )

                product_name = (
                    f"{rice_variety} - {product_type}".strip(" -")
                    if (rice_variety or product_type)
                    else f"Contract Product ({contract_code})"
                )
                desc_parts = []
                if product_description and str(product_description).strip():
                    desc_parts.append(str(product_description).strip())
                if product_grade and str(product_grade).strip():
                    desc_parts.append(f"Grade: {str(product_grade).strip()}")
                receivable_description = " | ".join(desc_parts) if desc_parts else None

                clean_terms = str(agreed_terms or "").strip()
                traceable_terms = (
                    f"{contract_marker} {clean_terms}".strip()
                    if clean_terms
                    else contract_marker
                )

                expected_arrival = fulfillment_date or completed_now.date()

                # Insert into inbound_order as 'farmer_confirmed' (Ready to Receive in Miller Procurement)
                # Goods are NOT marked as physically received; Procurement performs QC & receiving.
                cursor.execute(
                    """
                    INSERT INTO inbound_order (
                        supplier_profile_id,
                        farmer_contact_id,
                        farm_profile_id,
                        farm_product_id,
                        batch_no,
                        product_name,
                        product_description,
                        product_photo,
                        ordered_quantity,
                        expected_arrival_date,
                        farmer_selling_price_per_kg,
                        farmer_terms,
                        status,
                        created_at,
                        updated_at
                    ) VALUES (
                        %s, NULL, %s, %s, %s,
                        %s, %s, %s,
                        %s, %s, %s, %s,
                        'farmer_confirmed', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
                    )
                    """,
                    [
                        supplier_profile_id,
                        c_farm_profile_id,
                        product_id,
                        batch_no,
                        product_name[:255],
                        receivable_description,
                        product_image,
                        contracted_qty_dec,
                        expected_arrival,
                        agreed_price_dec,
                        traceable_terms,
                    ],
                )
                inbound_order_id = cursor.lastrowid
                receivable_info = {
                    "inbound_order_id": inbound_order_id,
                    "batch_no": batch_no,
                    "status": "farmer_confirmed",
                }

                # 5. Notify Miller Procurement for the receiving branch
                try:
                    qty_display = (
                        f"{int(contracted_qty_dec):,} kg"
                        if contracted_qty_dec % 1 == 0
                        else f"{contracted_qty_dec:,.2f} kg"
                    )
                    cursor.execute(
                        """
                        INSERT INTO miller_employee_notifications (
                            supplier_profile_id,
                            employee_type,
                            notification_title,
                            notification_content,
                            action_url,
                            status,
                            seen_by_employee_id,
                            seen_at
                        ) VALUES (
                            %s, 'procurement', %s, %s, %s, 'unseen', NULL, NULL
                        )
                        """,
                        [
                            supplier_profile_id,
                            "New Contract Receivable Ready",
                            (
                                f"Completed contract {contract_code} ({qty_display} of {product_name}) "
                                f"from {farm_lot_name or farmer_name or 'Farmer'} has been transferred to "
                                f"Procurement Receivables under Batch {batch_no}."
                            ),
                            "/miller-procurement/receiving-orders",
                        ],
                    )
                except Exception as exc:
                    logger.warning(
                        "Could not insert procurement notification for completed contract %s: %s",
                        contract_code,
                        exc,
                    )

    logger.info(
        "Successfully completed contract %s for farm_profile %s -> Receivable %s",
        cid_int,
        farm_profile_id,
        receivable_info,
    )
    details = get_farmer_contract_details(farm_profile_id, cid_int)
    if details is not None:
        details["inventory_deducted_kg"] = float(contracted_qty_dec)
        details["updated_stock_quantity_kg"] = float(updated_stock_dec)
        if receivable_info is not None:
            details["receivable"] = receivable_info
            details["receivable_batch_no"] = receivable_info.get("batch_no")
            details["receivable_inbound_order_id"] = receivable_info.get("inbound_order_id")
    return details

import logging
import uuid
from datetime import date, datetime
from decimal import Decimal, InvalidOperation

from django.db import connection, transaction
from django.utils import timezone

from api.farmer_function.contracts.helpers import (
    persist_image_or_signature,
    require_drawn_signature,
    resolve_signature_info,
    save_offer_signature_file,
)
from .selectors import (
    compose_opportunity_terms,
    get_miller_application_details,
    get_miller_bidding_details,
    get_miller_contract_details,
    get_miller_posting_details,
    parse_opportunity_terms,
    resolve_authorized_branch_ids,
)

logger = logging.getLogger(__name__)


# ============================================================
# VALIDATION & PARSING HELPERS
# ============================================================

def _text(value, *, required=False, field_name="Value"):
    cleaned = str(value or "").strip()
    if required and not cleaned:
        raise ValueError(f"{field_name} is required.")
    return cleaned


def _positive_id(value, field_name):
    try:
        normalized = int(value)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"{field_name} is invalid.") from exc
    if normalized <= 0:
        raise ValueError(f"{field_name} is invalid.")
    return normalized


def _positive_decimal(value, *, field_name, required=True):
    if value is None or str(value).strip() == "":
        if required:
            raise ValueError(f"{field_name} is required.")
        return None
    try:
        normalized = Decimal(str(value).strip().replace(",", ""))
    except (InvalidOperation, TypeError, ValueError) as exc:
        raise ValueError(f"{field_name} must be a valid number.") from exc
    if not normalized.is_finite() or normalized <= 0:
        raise ValueError(f"{field_name} must be greater than zero.")
    return normalized


def _date_value(value, *, field_name, required=True):
    if value is None or str(value).strip() == "":
        if required:
            raise ValueError(f"{field_name} is required.")
        return None
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    try:
        return date.fromisoformat(str(value).strip()[:10])
    except (TypeError, ValueError) as exc:
        raise ValueError(f"{field_name} must use YYYY-MM-DD format.") from exc


def _bool_value(value, *, field_name):
    if isinstance(value, bool):
        return value
    normalized = str(value or "").strip().lower()
    if normalized in {"true", "1", "yes", "on"}:
        return True
    if normalized in {"false", "0", "no", "off", ""}:
        return False
    raise ValueError(f"{field_name} must be true or false.")


def _normalize_product_type(value):
    clean = _text(value, required=True, field_name="Product Type").lower().replace(" ", "_")
    if clean in {"unmilled_palay", "unmilled", "palay"}:
        return "Unmilled Palay"
    if clean in {"milled_rice", "milled", "rice"}:
        return "Milled Rice"
    raise ValueError("Invalid Product Type. Must be Unmilled Palay or Milled Rice.")


def _normalize_fulfillment_method(value):
    clean = _text(value, required=True, field_name="Fulfillment Method").lower().replace(" ", "_")
    if clean in {"buyer_pickup", "pickup"}:
        return "Buyer Pickup"
    if clean in {"farmer_delivery", "delivery"}:
        return "Farmer Delivery"
    raise ValueError("Invalid Fulfillment Method. Must be Buyer Pickup or Farmer Delivery.")


def _location_text(*parts):
    cleaned = [str(part).strip() for part in parts if part and str(part).strip()]
    return ", ".join(cleaned) or "To be coordinated by both parties."


def _assert_active_miller_branch(cursor, supplier_profile_id, miller_user_id=None):
    """
    Verify that the target supplier_profile_id belongs to an active Miller Manager
    (and specifically to `miller_user_id` when provided).
    """
    sp_id = _positive_id(supplier_profile_id, "Miller Branch")
    params = [sp_id]
    user_clause = ""
    if miller_user_id is not None:
        uid = _positive_id(miller_user_id, "Authenticated Miller")
        user_clause = "AND u.user_id = %s"
        params.append(uid)

    cursor.execute(
        f"""
        SELECT
            sp.supplier_profile_id,
            sp.user_id,
            sp.business_name,
            sp.street_address,
            sp.barangay,
            sp.municipality,
            sp.province,
            sp.postal_code
        FROM supplier_profiles sp
        INNER JOIN users u ON u.user_id = sp.user_id
        WHERE sp.supplier_profile_id = %s
          {user_clause}
          AND u.user_role = 'miller_manager'
          AND u.status = 'active'
        LIMIT 1
        """,
        params,
    )
    row = cursor.fetchone()
    if not row:
        raise ValueError("Authorized Miller Manager branch is unavailable or inactive.")
    return {
        "supplier_profile_id": row[0],
        "user_id": row[1],
        "business_name": row[2],
        "street_address": row[3] or "",
        "barangay": row[4] or "",
        "municipality": row[5] or "",
        "province": row[6] or "",
        "postal_code": row[7] or "",
    }


def _resolve_target_branch_id(default_supplier_profile_id, data, miller_user_id=None):
    requested = None
    if isinstance(data, dict):
        requested = data.get("supplier_profile_id") or data.get("branch_id")
    if requested not in (None, ""):
        target_id = _positive_id(requested, "Receiving Miller Branch")
        if miller_user_id is not None:
            resolve_authorized_branch_ids(miller_user_id, target_id)
        return target_id
    return _positive_id(default_supplier_profile_id, "Miller Branch")


# ============================================================
# SEGMENT 2: POSTINGS (SHARED WITH FARMER OPPORTUNITIES)
# ============================================================

def _validate_posting_payload(data, *, target_supplier_profile_id, product_image_file=None):
    data = data or {}
    today = timezone.localdate()

    application_deadline = _date_value(
        data.get("application_deadline"), field_name="Application Deadline"
    )
    fulfillment_date = _date_value(
        data.get("required_fulfillment_date"), field_name="Required Fulfillment Date"
    )
    if application_deadline < today:
        raise ValueError("Application Deadline cannot be in the past.")
    if fulfillment_date < application_deadline:
        raise ValueError("Required Fulfillment Date cannot be before Application Deadline.")

    product_type = _normalize_product_type(data.get("product_type"))
    rice_variety = _text(data.get("rice_variety"), required=True, field_name="Rice Variety")
    product_grade = _text(data.get("product_grade")) or None
    product_description = _text(data.get("product_description")) or None
    quantity = _positive_decimal(data.get("required_quantity_kg"), field_name="Required Quantity")
    buying_price = _positive_decimal(data.get("buying_price_per_kg"), field_name="Buying Price")
    partial_allowed = _bool_value(
        data.get("partial_quantity_allowed", False), field_name="Partial Quantity Allowed"
    )
    negotiation_allowed = _bool_value(
        data.get("price_negotiation_allowed", False), field_name="Price Negotiation Allowed"
    )
    fulfillment_method = _normalize_fulfillment_method(data.get("fulfillment_method"))

    raw_image = product_image_file if product_image_file is not None else data.get("product_image")
    stored_image = (
        persist_image_or_signature(
            raw_image,
            subfolder="contract_postings",
            owner_id=target_supplier_profile_id,
        )
        if raw_image
        else None
    )

    pickup_loc = None
    if fulfillment_method == "Buyer Pickup":
        prov = _text(data.get("fulfillment_province"))
        mun = _text(data.get("fulfillment_municipality"))
        brgy = _text(data.get("fulfillment_barangay"))
        street = _text(data.get("fulfillment_street_address"))
        postal = _text(data.get("fulfillment_postal_code"))
        if any([prov, mun, brgy, street]):
            pickup_loc = {
                "street": street,
                "barangay": brgy,
                "municipality": mun,
                "province": prov,
                "postal": postal,
            }

    terms_raw = data.get("proposed_deal_terms") or data.get("proposed_terms")
    notes_raw = data.get("additional_notes_to_farmers") or data.get("additional_notes")
    composed_terms = compose_opportunity_terms(terms_raw, notes_raw, pickup_loc)

    deadline_dt = f"{application_deadline.isoformat()} 23:59:59"

    return {
        "application_deadline_dt": deadline_dt,
        "product_type": product_type,
        "rice_variety": rice_variety[:100],
        "product_grade": product_grade[:100] if product_grade else None,
        "product_description": product_description,
        "product_image": stored_image,
        "required_quantity_kg": quantity,
        "buying_price_per_kg": buying_price,
        "required_fulfillment_date": fulfillment_date,
        "partial_quantity_allowed": 1 if partial_allowed else 0,
        "price_negotiation_allowed": 1 if negotiation_allowed else 0,
        "fulfillment_method": fulfillment_method,
        "proposed_terms": composed_terms,
    }


@transaction.atomic
def create_posting(
    supplier_profile_id,
    data,
    *,
    miller_user_id=None,
    product_image_file=None,
):
    target_branch_id = _resolve_target_branch_id(
        supplier_profile_id, data, miller_user_id=miller_user_id
    )
    validated = _validate_posting_payload(
        data,
        target_supplier_profile_id=target_branch_id,
        product_image_file=product_image_file,
    )

    with connection.cursor() as cursor:
        _assert_active_miller_branch(cursor, target_branch_id, miller_user_id=miller_user_id)
        opp_code = f"OPP-{timezone.localdate().year}-{uuid.uuid4().hex[:6].upper()}"

        cursor.execute(
            """
            INSERT INTO existing_grainrise_farmer_contract_opportunities (
                supplier_profile_id,
                opportunity_code,
                product_type,
                rice_variety,
                product_description,
                product_image,
                product_grade,
                required_quantity_kg,
                buying_price_per_kg,
                required_fulfillment_date,
                fulfillment_method,
                partial_quantity_allowed,
                price_negotiation_allowed,
                proposed_terms,
                application_deadline,
                opportunity_status
            ) VALUES (
                %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'open'
            )
            """,
            [
                target_branch_id,
                opp_code,
                validated["product_type"],
                validated["rice_variety"],
                validated["product_description"],
                validated["product_image"],
                validated["product_grade"],
                validated["required_quantity_kg"],
                validated["buying_price_per_kg"],
                validated["required_fulfillment_date"],
                validated["fulfillment_method"],
                validated["partial_quantity_allowed"],
                validated["price_negotiation_allowed"],
                validated["proposed_terms"],
                validated["application_deadline_dt"],
            ],
        )
        opp_id = cursor.lastrowid

    details = get_miller_posting_details(
        target_branch_id, opp_id, miller_user_id=miller_user_id
    )
    return details["posting"] if details else {"posting_id": opp_id, "posting_code": opp_code}


@transaction.atomic
def edit_posting(
    supplier_profile_id,
    posting_id,
    data,
    *,
    miller_user_id=None,
    product_image_file=None,
):
    posting_id = _positive_id(posting_id, "Posting ID")
    if miller_user_id is not None:
        branch_ids, _ = resolve_authorized_branch_ids(miller_user_id)
    else:
        branch_ids = [_positive_id(supplier_profile_id, "Miller Branch")]

    placeholders = ", ".join(["%s"] * len(branch_ids))

    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT opportunity_id, supplier_profile_id, opportunity_status
            FROM existing_grainrise_farmer_contract_opportunities
            WHERE opportunity_id = %s
              AND supplier_profile_id IN ({placeholders})
            FOR UPDATE
            """,
            [posting_id] + branch_ids,
        )
        row = cursor.fetchone()
        if not row:
            raise ValueError("Posting was not found or does not belong to your account.")
        owner_branch_id = row[1]
        current_status = str(row[2] or "").strip().lower()

        _assert_active_miller_branch(cursor, owner_branch_id, miller_user_id=miller_user_id)

        if current_status != "open":
            raise ValueError("Only open Postings can be edited.")

        cursor.execute(
            """
            SELECT COUNT(*)
            FROM existing_grainrise_farmer_contract_applications
            WHERE opportunity_id = %s
            """,
            [posting_id],
        )
        if cursor.fetchone()[0] > 0:
            raise ValueError(
                "This Posting already has Farmer applications and cannot be edited. "
                "Close it and create a new Posting if the terms must change."
            )

        validated = _validate_posting_payload(
            data,
            target_supplier_profile_id=owner_branch_id,
            product_image_file=product_image_file,
        )

        cursor.execute(
            """
            UPDATE existing_grainrise_farmer_contract_opportunities
            SET product_type = %s,
                rice_variety = %s,
                product_description = %s,
                product_image = %s,
                product_grade = %s,
                required_quantity_kg = %s,
                buying_price_per_kg = %s,
                required_fulfillment_date = %s,
                fulfillment_method = %s,
                partial_quantity_allowed = %s,
                price_negotiation_allowed = %s,
                proposed_terms = %s,
                application_deadline = %s,
                updated_at = CURRENT_TIMESTAMP
            WHERE opportunity_id = %s
              AND supplier_profile_id = %s
            """,
            [
                validated["product_type"],
                validated["rice_variety"],
                validated["product_description"],
                validated["product_image"],
                validated["product_grade"],
                validated["required_quantity_kg"],
                validated["buying_price_per_kg"],
                validated["required_fulfillment_date"],
                validated["fulfillment_method"],
                validated["partial_quantity_allowed"],
                validated["price_negotiation_allowed"],
                validated["proposed_terms"],
                validated["application_deadline_dt"],
                posting_id,
                owner_branch_id,
            ],
        )

    details = get_miller_posting_details(
        owner_branch_id, posting_id, miller_user_id=miller_user_id
    )
    return details["posting"] if details else {"posting_id": posting_id}


@transaction.atomic
def close_posting(supplier_profile_id, posting_id, *, miller_user_id=None):
    posting_id = _positive_id(posting_id, "Posting ID")
    if miller_user_id is not None:
        branch_ids, _ = resolve_authorized_branch_ids(miller_user_id)
    else:
        branch_ids = [_positive_id(supplier_profile_id, "Miller Branch")]

    placeholders = ", ".join(["%s"] * len(branch_ids))

    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT opportunity_id, supplier_profile_id, opportunity_code, opportunity_status
            FROM existing_grainrise_farmer_contract_opportunities
            WHERE opportunity_id = %s
              AND supplier_profile_id IN ({placeholders})
            FOR UPDATE
            """,
            [posting_id] + branch_ids,
        )
        row = cursor.fetchone()
        if not row:
            raise ValueError("Posting was not found or does not belong to your account.")
        owner_branch_id = row[1]
        opp_code = row[2]
        current_status = str(row[3] or "").strip().lower()

        _assert_active_miller_branch(cursor, owner_branch_id, miller_user_id=miller_user_id)

        if current_status != "open":
            raise ValueError("Posting is no longer open and cannot be closed.")

        cursor.execute(
            """
            UPDATE existing_grainrise_farmer_contract_opportunities
            SET opportunity_status = 'closed',
                updated_at = CURRENT_TIMESTAMP
            WHERE opportunity_id = %s
              AND supplier_profile_id = %s
              AND opportunity_status = 'open'
            """,
            [posting_id, owner_branch_id],
        )

    return {
        "posting_id": posting_id,
        "posting_code": opp_code,
        "posting_status": "closed",
    }


# ============================================================
# SEGMENT 1: BIDDING OFFERS
# ============================================================

def _validate_offer_payload(data):
    data = data or {}
    price = _positive_decimal(
        data.get("offered_buying_price_per_kg") or data.get("offered_price_per_kg"),
        field_name="Offered Buying Price",
    )
    quantity = _positive_decimal(
        data.get("offered_quantity_kg"), field_name="Offered Quantity"
    )
    fulfillment_date = _date_value(
        data.get("proposed_fulfillment_date"), field_name="Proposed Fulfillment Date"
    )
    fulfillment_method = _normalize_fulfillment_method(data.get("fulfillment_method"))
    signature = require_drawn_signature(
        data.get("miller_signature_path") or data.get("signature"),
        label="Miller electronic signature",
    )

    return {
        "price": price,
        "quantity": quantity,
        "fulfillment_date": fulfillment_date,
        "fulfillment_method": fulfillment_method,
        "terms": _text(data.get("proposed_terms")) or None,
        "notes": _text(
            data.get("additional_notes_to_farmer") or data.get("additional_notes")
        )
        or None,
        "signature": signature,
    }


def _lock_open_bidding(cursor, bidding_id):
    cursor.execute(
        """
        SELECT
            b.bidding_id,
            b.farm_profile_id,
            b.farm_product_id,
            b.quantity_open_kg,
            b.minimum_price_per_kg,
            b.preferred_fulfillment_date,
            b.bidding_deadline_at,
            b.bidding_status,
            b.bidding_code
        FROM existing_grainrise_farmer_open_biddings b
        WHERE b.bidding_id = %s
        FOR UPDATE
        """,
        [bidding_id],
    )
    row = cursor.fetchone()
    if not row:
        raise ValueError("Farmer bidding was not found.")
    if str(row[7] or "").strip().lower() != "open":
        raise ValueError("This Farmer bidding is no longer open.")

    deadline = row[6]
    if deadline:
        now_naive = timezone.localtime(timezone.now()).replace(tzinfo=None)
        dl_naive = deadline.replace(tzinfo=None) if getattr(deadline, "tzinfo", None) else deadline
        if dl_naive <= now_naive:
            raise ValueError("The bidding deadline has already passed.")

    # Reject if an offer has already been accepted (even if stored status was not updated)
    cursor.execute(
        """
        SELECT COUNT(*), COALESCE(SUM(offered_quantity_kg), 0)
        FROM existing_grainrise_farmer_bidding_offers
        WHERE bidding_id = %s
          AND offer_status = 'Accepted'
        """,
        [bidding_id],
    )
    accepted_count, already_accepted_raw = cursor.fetchone()
    if int(accepted_count or 0) > 0:
        raise ValueError("This Farmer bidding has already been awarded and is no longer accepting offers.")

    already_accepted = Decimal(str(already_accepted_raw or 0))
    remaining_qty = max(Decimal("0"), Decimal(str(row[3] or 0)) - already_accepted)
    if remaining_qty <= 0:
        raise ValueError("This Farmer bidding has no remaining open quantity.")

    return {
        "bidding_id": row[0],
        "farm_profile_id": row[1],
        "farm_product_id": row[2],
        "quantity_open_kg": Decimal(str(row[3] or 0)),
        "remaining_quantity_kg": remaining_qty,
        "minimum_price_per_kg": Decimal(str(row[4])) if row[4] is not None else None,
        "preferred_fulfillment_date": row[5],
        "bidding_deadline_at": deadline,
        "bidding_status": row[7],
        "bidding_code": row[8],
    }


@transaction.atomic
def submit_offer(supplier_profile_id, bidding_id, data, *, miller_user_id=None):
    bidding_id = _positive_id(bidding_id, "Bidding ID")
    target_branch_id = _resolve_target_branch_id(
        supplier_profile_id, data, miller_user_id=miller_user_id
    )
    offer = _validate_offer_payload(data)

    if offer["fulfillment_date"] < timezone.localdate():
        raise ValueError("Proposed Fulfillment Date cannot be in the past.")

    if miller_user_id is not None:
        branch_ids, _ = resolve_authorized_branch_ids(miller_user_id)
    else:
        branch_ids = [target_branch_id]
    placeholders = ", ".join(["%s"] * len(branch_ids))

    with connection.cursor() as cursor:
        _assert_active_miller_branch(cursor, target_branch_id, miller_user_id=miller_user_id)
        bidding = _lock_open_bidding(cursor, bidding_id)

        if offer["quantity"] > bidding["remaining_quantity_kg"]:
            raise ValueError(
                f"Offered Quantity ({offer['quantity']} kg) exceeds the remaining quantity open for bidding ({bidding['remaining_quantity_kg']} kg)."
            )
        if bidding["minimum_price_per_kg"] is not None and offer["price"] < bidding["minimum_price_per_kg"]:
            raise ValueError(
                f"Offered Buying Price must be at least ₱{bidding['minimum_price_per_kg']:,.2f}/kg."
            )

        cursor.execute(
            f"""
            SELECT bidding_offer_id, offer_status
            FROM existing_grainrise_farmer_bidding_offers
            WHERE bidding_id = %s
              AND supplier_profile_id IN ({placeholders})
              AND offer_status IN ('Pending', 'Accepted')
            LIMIT 1
            """,
            [bidding_id] + branch_ids,
        )
        if cursor.fetchone():
            raise ValueError("Your Miller business already has an active offer for this bidding.")

        offer_code = f"OFF-{timezone.localdate().year}-{uuid.uuid4().hex[:6].upper()}"
        cursor.execute(
            """
            INSERT INTO existing_grainrise_farmer_bidding_offers (
                farm_profile_id,
                bidding_id,
                supplier_profile_id,
                offer_code,
                offered_quantity_kg,
                offered_price_per_kg,
                proposed_fulfillment_date,
                fulfillment_method,
                proposed_terms,
                additional_notes,
                offer_status
            ) VALUES (
                %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'Pending'
            )
            """,
            [
                bidding["farm_profile_id"],
                bidding_id,
                target_branch_id,
                offer_code,
                offer["quantity"],
                offer["price"],
                offer["fulfillment_date"],
                offer["fulfillment_method"],
                offer["terms"],
                offer["notes"],
            ],
        )
        offer_id = cursor.lastrowid

    # Persist Miller offer signature under MEDIA_ROOT so it displays on details/edit
    # and transfers automatically to the contract when Farmer accepts the offer.
    sig_url = save_offer_signature_file(offer_id, offer["signature"])

    return {
        "offer_id": offer_id,
        "bidding_offer_id": offer_id,
        "offer_code": offer_code,
        "bidding_id": bidding_id,
        "supplier_profile_id": target_branch_id,
        "offer_status": "pending",
        "miller_signature_path": sig_url,
    }


@transaction.atomic
def edit_offer(supplier_profile_id, offer_id, data, *, miller_user_id=None):
    offer_id = _positive_id(offer_id, "Offer ID")
    offer = _validate_offer_payload(data)

    if offer["fulfillment_date"] < timezone.localdate():
        raise ValueError("Proposed Fulfillment Date cannot be in the past.")

    if miller_user_id is not None:
        branch_ids, _ = resolve_authorized_branch_ids(miller_user_id)
    else:
        branch_ids = [_positive_id(supplier_profile_id, "Miller Branch")]
    placeholders = ", ".join(["%s"] * len(branch_ids))

    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT bidding_offer_id, bidding_id, supplier_profile_id, offer_status, offer_code
            FROM existing_grainrise_farmer_bidding_offers
            WHERE bidding_offer_id = %s
              AND supplier_profile_id IN ({placeholders})
            FOR UPDATE
            """,
            [offer_id] + branch_ids,
        )
        existing = cursor.fetchone()
        if not existing:
            raise ValueError("Offer was not found or does not belong to your account.")

        bidding_id = existing[1]
        owner_branch_id = existing[2]
        current_status = str(existing[3] or "").strip().lower()
        offer_code = existing[4]

        _assert_active_miller_branch(cursor, owner_branch_id, miller_user_id=miller_user_id)

        if current_status != "pending":
            raise ValueError("Only pending offers can be edited.")

        bidding = _lock_open_bidding(cursor, bidding_id)

        if offer["quantity"] > bidding["remaining_quantity_kg"]:
            raise ValueError(
                f"Offered Quantity ({offer['quantity']} kg) exceeds the remaining quantity open for bidding ({bidding['remaining_quantity_kg']} kg)."
            )
        if bidding["minimum_price_per_kg"] is not None and offer["price"] < bidding["minimum_price_per_kg"]:
            raise ValueError(
                f"Offered Buying Price must be at least ₱{bidding['minimum_price_per_kg']:,.2f}/kg."
            )

        cursor.execute(
            """
            UPDATE existing_grainrise_farmer_bidding_offers
            SET offered_price_per_kg = %s,
                offered_quantity_kg = %s,
                proposed_fulfillment_date = %s,
                fulfillment_method = %s,
                proposed_terms = %s,
                additional_notes = %s,
                updated_at = CURRENT_TIMESTAMP
            WHERE bidding_offer_id = %s
              AND supplier_profile_id = %s
            """,
            [
                offer["price"],
                offer["quantity"],
                offer["fulfillment_date"],
                offer["fulfillment_method"],
                offer["terms"],
                offer["notes"],
                offer_id,
                owner_branch_id,
            ],
        )

    sig_url = save_offer_signature_file(offer_id, offer["signature"])

    return {
        "offer_id": offer_id,
        "bidding_offer_id": offer_id,
        "offer_code": offer_code,
        "bidding_id": bidding_id,
        "offer_status": "pending",
        "miller_signature_path": sig_url,
    }


@transaction.atomic
def withdraw_offer(supplier_profile_id, offer_id, data=None, *, miller_user_id=None):
    offer_id = _positive_id(offer_id, "Offer ID")
    data = data or {}
    withdrawal_reason = (
        _text(data.get("withdrawal_reason") or data.get("reason"))
        or "Withdrawn by Miller Manager while bidding was open."
    )

    if miller_user_id is not None:
        branch_ids, _ = resolve_authorized_branch_ids(miller_user_id)
    else:
        branch_ids = [_positive_id(supplier_profile_id, "Miller Branch")]
    placeholders = ", ".join(["%s"] * len(branch_ids))

    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT
                o.bidding_offer_id,
                o.bidding_id,
                o.supplier_profile_id,
                o.offer_status,
                o.offer_code,
                b.bidding_status,
                b.bidding_deadline_at
            FROM existing_grainrise_farmer_bidding_offers o
            INNER JOIN existing_grainrise_farmer_open_biddings b ON b.bidding_id = o.bidding_id
            WHERE o.bidding_offer_id = %s
              AND o.supplier_profile_id IN ({placeholders})
            FOR UPDATE
            """,
            [offer_id] + branch_ids,
        )
        row = cursor.fetchone()
        if not row:
            raise ValueError("Offer was not found or does not belong to your account.")

        owner_branch_id = row[2]
        offer_status = str(row[3] or "").strip().lower()
        offer_code = row[4]
        bidding_status = str(row[5] or "").strip().lower()
        bidding_deadline = row[6]

        _assert_active_miller_branch(cursor, owner_branch_id, miller_user_id=miller_user_id)

        if offer_status != "pending":
            raise ValueError("This offer can no longer be withdrawn.")
        if bidding_status != "open":
            raise ValueError("This bidding is no longer open for offer withdrawal.")
        if bidding_deadline:
            now_naive = timezone.localtime(timezone.now()).replace(tzinfo=None)
            dl_naive = (
                bidding_deadline.replace(tzinfo=None)
                if getattr(bidding_deadline, "tzinfo", None)
                else bidding_deadline
            )
            if dl_naive <= now_naive:
                raise ValueError("The bidding deadline has passed; this offer can no longer be withdrawn.")

        cursor.execute(
            """
            UPDATE existing_grainrise_farmer_bidding_offers
            SET offer_status = 'Withdrawn',
                withdrawal_reason = %s,
                withdrawn_at = CURRENT_TIMESTAMP,
                responded_at = CURRENT_TIMESTAMP,
                updated_at = CURRENT_TIMESTAMP
            WHERE bidding_offer_id = %s
              AND supplier_profile_id = %s
            """,
            [withdrawal_reason, offer_id, owner_branch_id],
        )

    return {
        "offer_id": offer_id,
        "offer_code": offer_code,
        "offer_status": "withdrawn",
        "withdrawal_reason": withdrawal_reason,
    }


# ============================================================
# SEGMENT 2B: FARMER APPLICATION REVIEW / APPROVAL / DECLINE
# ============================================================

@transaction.atomic
def start_application_review(supplier_profile_id, application_id, *, miller_user_id=None):
    application_id = _positive_id(application_id, "Application ID")
    if miller_user_id is not None:
        branch_ids, _ = resolve_authorized_branch_ids(miller_user_id)
    else:
        branch_ids = [_positive_id(supplier_profile_id, "Miller Branch")]
    placeholders = ", ".join(["%s"] * len(branch_ids))

    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT a.application_id, a.application_code, a.application_status, o.supplier_profile_id
            FROM existing_grainrise_farmer_contract_applications a
            INNER JOIN existing_grainrise_farmer_contract_opportunities o ON o.opportunity_id = a.opportunity_id
            WHERE a.application_id = %s
              AND o.supplier_profile_id IN ({placeholders})
            FOR UPDATE
            """,
            [application_id] + branch_ids,
        )
        row = cursor.fetchone()
        if not row:
            raise ValueError("Application was not found or does not belong to your account.")

        _assert_active_miller_branch(cursor, row[3], miller_user_id=miller_user_id)

        if str(row[2] or "").strip().lower() != "pending":
            return {
                "application_id": row[0],
                "application_code": row[1],
                "application_status": str(row[2] or "").strip().lower().replace(" ", "_"),
            }

        cursor.execute(
            """
            UPDATE existing_grainrise_farmer_contract_applications
            SET application_status = 'Under Review',
                updated_at = CURRENT_TIMESTAMP
            WHERE application_id = %s
              AND application_status = 'Pending'
            """,
            [application_id],
        )

    return {
        "application_id": application_id,
        "application_code": row[1],
        "application_status": "under_review",
    }


def _decline_remaining_applications(cursor, opportunity_id, excluded_application_id):
    cursor.execute(
        """
        SELECT application_id
        FROM existing_grainrise_farmer_contract_applications
        WHERE opportunity_id = %s
          AND application_id <> %s
          AND application_status IN ('Pending', 'Under Review')
        FOR UPDATE
        """,
        [opportunity_id, excluded_application_id],
    )
    remaining_ids = [r[0] for r in cursor.fetchall()]

    for rem_app_id in remaining_ids:
        cursor.execute(
            """
            UPDATE existing_grainrise_farmer_contract_applications
            SET application_status = 'Declined',
                cancellation_reason = 'Posting requirement already fulfilled: The Miller completed the required procurement quantity.',
                cancelled_at = CURRENT_TIMESTAMP,
                updated_at = CURRENT_TIMESTAMP
            WHERE application_id = %s
            """,
            [rem_app_id],
        )
        cursor.execute(
            """
            UPDATE existing_grainrise_farmer_inventory_commitments
            SET commitment_status = 'Released',
                released_quantity_kg = committed_quantity_kg,
                updated_at = CURRENT_TIMESTAMP
            WHERE application_id = %s
              AND commitment_status = 'Active'
            """,
            [rem_app_id],
        )


@transaction.atomic
def approve_application(supplier_profile_id, application_id, data=None, *, miller_user_id=None):
    """
    Approve an eligible Farmer application and atomically create the corresponding
    Current Contract visible on BOTH Farmer and Miller sides (unchanged-terms rule:
    no redundant Farmer confirmation required).
    """
    application_id = _positive_id(application_id, "Application ID")
    data = data or {}
    raw_miller_sig = _text(data.get("miller_signature_path") or data.get("signature")) or None

    if miller_user_id is not None:
        branch_ids, _ = resolve_authorized_branch_ids(miller_user_id)
    else:
        branch_ids = [_positive_id(supplier_profile_id, "Miller Branch")]
    placeholders = ", ".join(["%s"] * len(branch_ids))

    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT
                a.application_id,
                a.opportunity_id,
                a.farm_profile_id,
                a.farm_product_id,
                a.committed_quantity_kg,
                a.proposed_selling_price_per_kg,
                a.expected_availability_date,
                a.proposed_terms AS app_proposed_terms,
                a.farmer_signature,
                a.farmer_signed_at,
                a.application_status,
                -- Opportunity
                o.supplier_profile_id,
                o.required_quantity_kg,
                o.buying_price_per_kg,
                o.required_fulfillment_date,
                o.partial_quantity_allowed,
                o.price_negotiation_allowed,
                o.fulfillment_method,
                o.proposed_terms AS opp_proposed_terms,
                o.opportunity_status,
                -- Farm & Farmer
                fprof.street_address AS farm_street,
                fu.barangay AS farm_barangay,
                fprof.municipality AS farm_municipality,
                fprof.province AS farm_province,
                fprof.postal_code AS farm_postal,
                -- Product
                fp.stock_quantity_kg,
                fp.product_status
            FROM existing_grainrise_farmer_contract_applications a
            INNER JOIN existing_grainrise_farmer_contract_opportunities o ON o.opportunity_id = a.opportunity_id
            INNER JOIN farm_profile fprof ON fprof.farm_profile_id = a.farm_profile_id
            INNER JOIN users fu ON fu.user_id = fprof.user_id
            INNER JOIN existing_grainrise_farmer_products fp ON fp.farm_product_id = a.farm_product_id
            WHERE a.application_id = %s
              AND o.supplier_profile_id IN ({placeholders})
            FOR UPDATE
            """,
            [application_id] + branch_ids,
        )
        row = cursor.fetchone()
        if not row:
            raise ValueError("Application was not found or does not belong to your account.")

        (
            app_id,
            opp_id,
            farm_profile_id,
            farm_product_id,
            committed_qty,
            proposed_price,
            expected_avail_date,
            app_proposed_terms,
            farmer_signature,
            farmer_signed_at,
            app_status,
            owner_branch_id,
            required_qty,
            buying_price,
            req_fulfillment_date,
            partial_allowed,
            negotiation_allowed,
            fulfillment_method,
            opp_proposed_terms,
            opp_status,
            farm_street,
            farm_barangay,
            farm_municipality,
            farm_province,
            farm_postal,
            stock_qty,
            product_status,
        ) = row

        branch = _assert_active_miller_branch(cursor, owner_branch_id, miller_user_id=miller_user_id)

        app_status_clean = str(app_status or "").strip().lower()
        if app_status_clean not in {"pending", "under review", "under_review"}:
            raise ValueError(
                f"This application cannot be approved because its status is '{app_status}'."
            )

        if str(opp_status or "").strip().lower() == "cancelled":
            raise ValueError("The parent Posting has been cancelled.")

        if str(product_status or "").strip().lower() != "active":
            raise ValueError("The Farmer's linked inventory product is no longer active.")

        qty_dec = Decimal(str(committed_qty or 0))
        req_qty_dec = Decimal(str(required_qty or 0))
        stock_dec = Decimal(str(stock_qty or 0))

        if qty_dec <= 0:
            raise ValueError("Application quantity must be greater than zero.")
        if stock_dec < qty_dec:
            raise ValueError(
                "The Farmer's inventory product no longer has sufficient stock to fulfill this application."
            )

        # Ensure application doesn't already have a contract
        cursor.execute(
            """
            SELECT contract_id
            FROM existing_grainrise_farmer_contracts
            WHERE application_id = %s
            LIMIT 1
            """,
            [app_id],
        )
        if cursor.fetchone():
            raise ValueError("A contract already exists for this application.")

        # Check cumulative approved quantity on the posting
        cursor.execute(
            """
            SELECT COALESCE(SUM(committed_quantity_kg), 0)
            FROM existing_grainrise_farmer_contract_applications
            WHERE opportunity_id = %s
              AND application_status = 'Approved'
              AND application_id <> %s
            """,
            [opp_id, app_id],
        )
        already_approved = Decimal(str(cursor.fetchone()[0] or 0))
        if already_approved + qty_dec > req_qty_dec:
            raise ValueError(
                "Approving this application would exceed the Posting's required quantity."
            )

        agreed_price = (
            Decimal(str(proposed_price))
            if (negotiation_allowed and proposed_price is not None and Decimal(str(proposed_price)) > 0)
            else Decimal(str(buying_price))
        )

        clean_opp_terms, _, pickup_loc = parse_opportunity_terms(opp_proposed_terms)
        agreed_terms = (
            _text(app_proposed_terms)
            or clean_opp_terms
            or "Standard GrainRise Procurement Contract terms"
        )

        norm_method = str(fulfillment_method or "Buyer Pickup").strip()
        if norm_method.lower() in {"farmer_delivery", "farmer delivery"}:
            norm_method = "Farmer Delivery"
            fulfillment_location = _location_text(
                branch["street_address"],
                branch["barangay"],
                branch["municipality"],
                branch["province"],
                branch["postal_code"],
            )
        else:
            norm_method = "Buyer Pickup"
            if pickup_loc and any(pickup_loc.values()):
                fulfillment_location = _location_text(
                    pickup_loc.get("street"),
                    pickup_loc.get("barangay"),
                    pickup_loc.get("municipality"),
                    pickup_loc.get("province"),
                    pickup_loc.get("postal"),
                )
            else:
                fulfillment_location = _location_text(
                    farm_street,
                    farm_barangay,
                    farm_municipality,
                    farm_province,
                    farm_postal,
                )

        # Miller approval of an unchanged application does NOT require or fabricate a Miller signature.
        stored_miller_sig = None
        if raw_miller_sig:
            valid_miller_sig = require_drawn_signature(
                raw_miller_sig, label="Miller electronic signature"
            )
            stored_miller_sig = persist_image_or_signature(
                valid_miller_sig,
                subfolder="contract_signatures/miller",
                owner_id=owner_branch_id,
            )

        # 1. Update application status -> Approved
        cursor.execute(
            """
            UPDATE existing_grainrise_farmer_contract_applications
            SET application_status = 'Approved',
                updated_at = CURRENT_TIMESTAMP
            WHERE application_id = %s
            """,
            [app_id],
        )

        # 2. Insert shared Active Current Contract (visible immediately on both Farmer and Miller)
        contract_code = f"CTR-{timezone.localdate().year}-{uuid.uuid4().hex[:6].upper()}"
        cursor.execute(
            """
            INSERT INTO existing_grainrise_farmer_contracts (
                farm_profile_id,
                supplier_profile_id,
                farm_product_id,
                contract_code,
                contract_source,
                application_id,
                bidding_offer_id,
                contracted_quantity_kg,
                agreed_price_per_kg,
                contract_start_date,
                fulfillment_date,
                fulfillment_method,
                fulfillment_location,
                agreed_terms,
                farmer_signature,
                farmer_signed_at,
                miller_signature,
                miller_signed_at,
                contract_status
            ) VALUES (
                %s, %s, %s, %s, 'Application', %s, NULL,
                %s, %s, CURRENT_DATE, %s, %s, %s, %s,
                %s, %s, %s, %s, 'Active'
            )
            """,
            [
                farm_profile_id,
                owner_branch_id,
                farm_product_id,
                contract_code,
                app_id,
                qty_dec,
                agreed_price,
                req_fulfillment_date,
                norm_method,
                fulfillment_location[:500] if fulfillment_location else None,
                agreed_terms,
                farmer_signature,
                farmer_signed_at,
                stored_miller_sig,
                timezone.now() if stored_miller_sig else None,
            ],
        )
        contract_id = cursor.lastrowid

        # 3. Transfer Farmer inventory reservation from application -> contract (no double-counting!)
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

        cursor.execute(
            """
            INSERT INTO existing_grainrise_farmer_inventory_commitments (
                farm_profile_id,
                farm_product_id,
                contract_id,
                committed_quantity_kg,
                commitment_status
            ) VALUES (
                %s, %s, %s, %s, 'Active'
            )
            """,
            [farm_profile_id, farm_product_id, contract_id, qty_dec],
        )

        # 4. Close posting & decline remaining pending applications if requirement is met
        fulfilled_after = already_approved + qty_dec
        if fulfilled_after >= req_qty_dec or not bool(partial_allowed):
            cursor.execute(
                """
                UPDATE existing_grainrise_farmer_contract_opportunities
                SET opportunity_status = 'closed',
                    updated_at = CURRENT_TIMESTAMP
                WHERE opportunity_id = %s
                """,
                [opp_id],
            )
            _decline_remaining_applications(cursor, opp_id, app_id)

    return get_miller_contract_details(
        owner_branch_id, contract_id, miller_user_id=miller_user_id
    )


@transaction.atomic
def decline_application(supplier_profile_id, application_id, data, *, miller_user_id=None):
    application_id = _positive_id(application_id, "Application ID")
    data = data or {}
    reason = _text(
        data.get("decline_reason") or data.get("reason"),
        required=True,
        field_name="Reason for Decline",
    )
    remarks = _text(data.get("decline_remarks") or data.get("remarks"))
    full_reason = f"{reason}: {remarks}" if remarks else reason

    if miller_user_id is not None:
        branch_ids, _ = resolve_authorized_branch_ids(miller_user_id)
    else:
        branch_ids = [_positive_id(supplier_profile_id, "Miller Branch")]
    placeholders = ", ".join(["%s"] * len(branch_ids))

    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT a.application_id, a.application_status, o.supplier_profile_id
            FROM existing_grainrise_farmer_contract_applications a
            INNER JOIN existing_grainrise_farmer_contract_opportunities o ON o.opportunity_id = a.opportunity_id
            WHERE a.application_id = %s
              AND o.supplier_profile_id IN ({placeholders})
            FOR UPDATE
            """,
            [application_id] + branch_ids,
        )
        row = cursor.fetchone()
        if not row:
            raise ValueError("Application was not found or does not belong to your account.")

        owner_branch_id = row[2]
        _assert_active_miller_branch(cursor, owner_branch_id, miller_user_id=miller_user_id)

        if str(row[1] or "").strip().lower() not in {"pending", "under review", "under_review"}:
            raise ValueError("This application can no longer be declined.")

        cursor.execute(
            """
            UPDATE existing_grainrise_farmer_contract_applications
            SET application_status = 'Declined',
                cancellation_reason = %s,
                cancelled_at = CURRENT_TIMESTAMP,
                updated_at = CURRENT_TIMESTAMP
            WHERE application_id = %s
            """,
            [full_reason, application_id],
        )

        # Release Farmer's reserved inventory commitment
        cursor.execute(
            """
            UPDATE existing_grainrise_farmer_inventory_commitments
            SET commitment_status = 'Released',
                released_quantity_kg = committed_quantity_kg,
                updated_at = CURRENT_TIMESTAMP
            WHERE application_id = %s
              AND commitment_status = 'Active'
            """,
            [application_id],
        )

    return get_miller_application_details(
        owner_branch_id, application_id, miller_user_id=miller_user_id
    )


# ============================================================
# SEGMENT 3: CURRENT CONTRACT ACTIONS
# ============================================================

@transaction.atomic
def sign_contract(supplier_profile_id, contract_id, miller_signature_path, *, miller_user_id=None):
    contract_id = _positive_id(contract_id, "Contract ID")
    raw_sig = require_drawn_signature(
        miller_signature_path, label="Miller electronic signature"
    )

    if miller_user_id is not None:
        branch_ids, _ = resolve_authorized_branch_ids(miller_user_id)
    else:
        branch_ids = [_positive_id(supplier_profile_id, "Miller Branch")]
    placeholders = ", ".join(["%s"] * len(branch_ids))

    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT contract_id, supplier_profile_id, contract_status, miller_signature, miller_signed_at
            FROM existing_grainrise_farmer_contracts
            WHERE contract_id = %s
              AND supplier_profile_id IN ({placeholders})
            FOR UPDATE
            """,
            [contract_id] + branch_ids,
        )
        row = cursor.fetchone()
        if not row:
            raise ValueError("Contract was not found or does not belong to your account.")

        owner_branch_id = row[1]
        _assert_active_miller_branch(cursor, owner_branch_id, miller_user_id=miller_user_id)

        if str(row[2] or "").strip().lower() not in {"active", "void requested", "void_requested"}:
            raise ValueError("This contract is closed and can no longer be signed.")
        existing_sig_info = resolve_signature_info(row[3], row[4])
        if existing_sig_info["status"] == "signed":
            raise ValueError("This contract has already been signed by the Miller.")

        stored_sig = persist_image_or_signature(
            raw_sig,
            subfolder="contract_signatures/miller",
            owner_id=owner_branch_id,
        )

        cursor.execute(
            """
            UPDATE existing_grainrise_farmer_contracts
            SET miller_signature = %s,
                miller_signed_at = CURRENT_TIMESTAMP,
                updated_at = CURRENT_TIMESTAMP
            WHERE contract_id = %s
              AND supplier_profile_id = %s
              AND miller_signature IS NULL
            """,
            [stored_sig, contract_id, owner_branch_id],
        )

    return get_miller_contract_details(
        owner_branch_id, contract_id, miller_user_id=miller_user_id
    )


@transaction.atomic
def request_contract_void(supplier_profile_id, contract_id, data, *, miller_user_id=None):
    contract_id = _positive_id(contract_id, "Contract ID")
    data = data or {}
    reason = _text(
        data.get("void_reason") or data.get("reason"),
        required=True,
        field_name="Reason for Void Request",
    )
    remarks = _text(data.get("void_remarks") or data.get("remarks"))
    full_reason = f"{reason}: {remarks}" if remarks else reason

    if miller_user_id is not None:
        branch_ids, _ = resolve_authorized_branch_ids(miller_user_id)
    else:
        branch_ids = [_positive_id(supplier_profile_id, "Miller Branch")]
    placeholders = ", ".join(["%s"] * len(branch_ids))

    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT contract_id, supplier_profile_id, contract_status
            FROM existing_grainrise_farmer_contracts
            WHERE contract_id = %s
              AND supplier_profile_id IN ({placeholders})
            FOR UPDATE
            """,
            [contract_id] + branch_ids,
        )
        row = cursor.fetchone()
        if not row:
            raise ValueError("Contract was not found or does not belong to your account.")

        owner_branch_id = row[1]
        _assert_active_miller_branch(cursor, owner_branch_id, miller_user_id=miller_user_id)

        if str(row[2] or "").strip().lower() != "active":
            raise ValueError(
                f"Contract cannot be voided in its current state ({row[2]})."
            )

        cursor.execute(
            """
            UPDATE existing_grainrise_farmer_contracts
            SET contract_status = 'Void Requested',
                void_reason = %s,
                updated_at = CURRENT_TIMESTAMP
            WHERE contract_id = %s
              AND supplier_profile_id = %s
              AND contract_status = 'Active'
            """,
            [full_reason, contract_id, owner_branch_id],
        )

    return get_miller_contract_details(
        owner_branch_id, contract_id, miller_user_id=miller_user_id
    )

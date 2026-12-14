import re
from datetime import date, datetime
from decimal import Decimal

from django.db import connection
from django.utils import timezone

from api.farmer_function.contracts.helpers import (
    get_offer_signature_url,
    resolve_media_url,
    resolve_signature_info,
)


# ============================================================
# SERIALIZATION & NORMALIZATION HELPERS
# ============================================================

def _serialize_val(val):
    if isinstance(val, Decimal):
        return float(val)
    if isinstance(val, (datetime, date)):
        return val.isoformat()
    return val


def _rows_to_dicts(cursor):
    columns = [column[0] for column in cursor.description]
    return [dict(zip(columns, row)) for row in cursor.fetchall()]


def _row_to_dict(cursor):
    row = cursor.fetchone()
    if row is None:
        return None
    columns = [column[0] for column in cursor.description]
    return dict(zip(columns, row))


def _normalize_id(value, label):
    try:
        value = int(value)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"Invalid {label}.") from exc
    if value <= 0:
        raise ValueError(f"Invalid {label}.")
    return value


def _normalize_text(value):
    return str(value or "").strip()


def _normalize_status_key(value):
    return str(value or "").strip().lower().replace(" ", "_")


def _normalize_product_type_db(value):
    """Map UI/API product type variants to the MySQL ENUM ('Unmilled Palay', 'Milled Rice')."""
    clean = _normalize_text(value).lower().replace(" ", "_")
    if not clean:
        return ""
    if clean in {"unmilled_palay", "unmilled", "palay"}:
        return "Unmilled Palay"
    if clean in {"milled_rice", "milled", "rice"}:
        return "Milled Rice"
    raise ValueError("Invalid product type.")


def _normalize_product_type_key(value):
    clean = _normalize_text(value).lower().replace(" ", "_")
    if clean in {"unmilled_palay", "unmilled", "palay"}:
        return "unmilled_palay"
    if clean in {"milled_rice", "milled", "rice"}:
        return "milled_rice"
    return clean


def _normalize_fulfillment_method_key(value):
    clean = _normalize_text(value).lower().replace(" ", "_")
    if clean in {"farmer_delivery", "delivery"}:
        return "farmer_delivery"
    return "buyer_pickup"


def _normalize_month(value):
    if not value:
        return None
    month = _normalize_id(value, "month")
    if month > 12:
        raise ValueError("Invalid month.")
    return month


def parse_opportunity_terms(raw_terms):
    """
    Reversibly unpack optional structured `[Additional Notes]` and `[Pickup Location]`
    sections stored in `existing_grainrise_farmer_contract_opportunities.proposed_terms`
    without altering the database schema.
    """
    text = str(raw_terms or "")
    notes = ""
    pickup_loc = {}

    loc_match = re.search(r"\n*\[Pickup Location\]\n([^\n]+)", text)
    if loc_match:
        parts = [p.strip() for p in loc_match.group(1).split("|")]
        if len(parts) >= 4:
            pickup_loc = {
                "street": parts[0],
                "barangay": parts[1],
                "municipality": parts[2],
                "province": parts[3],
                "postal": parts[4] if len(parts) > 4 else "",
            }
        text = text[: loc_match.start()] + text[loc_match.end() :]

    notes_match = re.search(r"\n*\[Additional Notes\]\n([\s\S]*)$", text)
    if notes_match:
        notes = notes_match.group(1).strip()
        text = text[: notes_match.start()]

    return text.strip(), notes, pickup_loc


def compose_opportunity_terms(terms, notes=None, pickup_loc=None):
    """Compose clean terms string preserving optional notes and custom pickup location."""
    sections = []
    clean_terms = _normalize_text(terms)
    if clean_terms:
        sections.append(clean_terms)

    clean_notes = _normalize_text(notes)
    if clean_notes:
        sections.append(f"[Additional Notes]\n{clean_notes}")

    if pickup_loc and any(pickup_loc.get(k) for k in ("street", "barangay", "municipality", "province")):
        loc_line = " | ".join(
            [
                _normalize_text(pickup_loc.get("street")),
                _normalize_text(pickup_loc.get("barangay")),
                _normalize_text(pickup_loc.get("municipality")),
                _normalize_text(pickup_loc.get("province")),
                _normalize_text(pickup_loc.get("postal")),
            ]
        )
        sections.append(f"[Pickup Location]\n{loc_line}")

    return "\n\n".join(sections) or None


# ============================================================
# AUTHORIZED MILLER BRANCH HELPERS
# ============================================================

def list_owned_miller_branches(miller_user_id):
    """Return all supplier_profiles owned by the authenticated Miller Manager."""
    uid = _normalize_id(miller_user_id, "Miller User ID")
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                supplier_profile_id,
                user_id,
                business_name,
                organization_name,
                province,
                municipality,
                postal_code,
                barangay,
                street_address,
                official_email,
                official_contact_number
            FROM supplier_profiles
            WHERE user_id = %s
            ORDER BY created_at ASC, supplier_profile_id ASC
            """,
            [uid],
        )
        return _rows_to_dicts(cursor)


def resolve_authorized_branch_ids(miller_user_id, requested_branch_id=None):
    """
    Resolve authorized supplier_profile_ids for the authenticated Miller Manager.
    Never trusts an unowned branch_id from the client.
    """
    branches = list_owned_miller_branches(miller_user_id)
    owned_ids = [int(b["supplier_profile_id"]) for b in branches]
    if not owned_ids:
        raise ValueError("No authorized Miller branches found for this account.")

    if requested_branch_id not in (None, "", "all"):
        req_id = _normalize_id(requested_branch_id, "Branch ID")
        if req_id not in owned_ids:
            raise ValueError("Selected Miller branch is unauthorized or does not belong to your account.")
        return [req_id], branches

    return owned_ids, branches


def get_miller_business_address(supplier_profile_id, miller_user_id=None):
    supplier_id = _normalize_id(supplier_profile_id, "Miller Profile ID")
    params = [supplier_id]
    owner_clause = ""
    if miller_user_id is not None:
        owner_clause = "AND user_id = %s"
        params.append(_normalize_id(miller_user_id, "Miller User ID"))

    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT
                supplier_profile_id,
                user_id,
                business_name,
                organization_name,
                province,
                municipality,
                postal_code,
                barangay,
                street_address,
                official_email,
                official_contact_number
            FROM supplier_profiles
            WHERE supplier_profile_id = %s
              {owner_clause}
            LIMIT 1
            """,
            params,
        )
        row = _row_to_dict(cursor)

    if row and miller_user_id is not None:
        row["branches"] = list_owned_miller_branches(miller_user_id)
    return row


# ============================================================
# SEGMENT 1: BIDDING OFFERS
# ============================================================

def list_miller_biddings(
    supplier_profile_id,
    *,
    miller_user_id=None,
    branch_id="",
    search="",
    product_type="",
    rice_variety="",
    farmer_location="",
    bidding_status="",
    bidding_deadline="",
    sort_by="newest",
    active_only=True,
):
    sort_key = _normalize_text(sort_by).lower() or "newest"
    miller_municipality = ""
    miller_province = ""

    # Fast path: when querying across all owned branches without proximity sort,
    # scope own_offer directly via supplier_profiles.user_id to avoid an extra DB RTT.
    use_user_scoped_own_offer = (
        miller_user_id is not None
        and not _normalize_text(branch_id)
        and sort_key != "nearest"
    )

    if use_user_scoped_own_offer:
        own_offer_join_sql = """
                INNER JOIN supplier_profiles sp_own
                    ON sp_own.supplier_profile_id = o2.supplier_profile_id
                WHERE o2.bidding_id = b.bidding_id
                  AND sp_own.user_id = %s
        """
        own_offer_params = [_normalize_id(miller_user_id, "Miller User ID")]
    else:
        if miller_user_id is not None:
            branch_ids, branches = resolve_authorized_branch_ids(miller_user_id, branch_id or None)
        else:
            branch_ids = [_normalize_id(supplier_profile_id, "Miller Profile ID")]
            branches = []

        placeholders = ", ".join(["%s"] * len(branch_ids))
        own_offer_join_sql = f"""
                WHERE o2.bidding_id = b.bidding_id
                  AND o2.supplier_profile_id IN ({placeholders})
        """
        own_offer_params = list(branch_ids)

        if sort_key == "nearest":
            ref_branch = None
            if branches:
                ref_branch = next(
                    (b for b in branches if int(b["supplier_profile_id"]) == branch_ids[0]),
                    branches[0],
                )
            else:
                ref_branch = get_miller_business_address(branch_ids[0])
            miller_municipality = _normalize_text(ref_branch.get("municipality") if ref_branch else "").lower()
            miller_province = _normalize_text(ref_branch.get("province") if ref_branch else "").lower()

    status_clean = _normalize_text(bidding_status).lower()

    if active_only:
        if status_clean and status_clean != "open":
            return []
        conditions = [
            "b.bidding_status = 'open'",
            "b.bidding_deadline_at > NOW()",
            """
            NOT EXISTS (
                SELECT 1 FROM existing_grainrise_farmer_bidding_offers ao
                WHERE ao.bidding_id = b.bidding_id
                  AND ao.offer_status = 'Accepted'
            )
            """,
            "b.quantity_open_kg > 0",
        ]
    else:
        conditions = [
            """
            (
                (
                    b.bidding_status = 'open'
                    AND b.bidding_deadline_at > NOW()
                )
                OR own_offer.bidding_offer_id IS NOT NULL
            )
            """
        ]
    where_params = []

    search = _normalize_text(search)
    if search:
        keyword = f"%{search.lower()}%"
        conditions.append(
            """
            (
                LOWER(b.bidding_code) LIKE %s
                OR LOWER(COALESCE(fp.product_code, '')) LIKE %s
                OR LOWER(COALESCE(fp.rice_variety, '')) LIKE %s
                OR LOWER(COALESCE(fp.product_type, '')) LIKE %s
                OR LOWER(COALESCE(fp.product_description, '')) LIKE %s
                OR LOWER(COALESCE(fprof.farm_lot_name, '')) LIKE %s
                OR LOWER(COALESCE(fu.first_name, '')) LIKE %s
                OR LOWER(COALESCE(fu.last_name, '')) LIKE %s
                OR LOWER(CONCAT_WS(' ', fu.first_name, fu.last_name)) LIKE %s
            )
            """
        )
        where_params.extend([keyword] * 9)

    product_type_db = _normalize_product_type_db(product_type)
    if product_type_db:
        conditions.append("fp.product_type = %s")
        where_params.append(product_type_db)

    rice_variety = _normalize_text(rice_variety)
    if rice_variety:
        conditions.append("LOWER(COALESCE(fp.rice_variety, '')) LIKE %s")
        where_params.append(f"%{rice_variety.lower()}%")

    farmer_location = _normalize_text(farmer_location)
    if farmer_location:
        loc_kw = f"%{farmer_location.lower()}%"
        conditions.append(
            """
            (
                LOWER(COALESCE(fprof.province, '')) LIKE %s
                OR LOWER(COALESCE(fprof.municipality, '')) LIKE %s
                OR LOWER(COALESCE(fu.barangay, '')) LIKE %s
                OR LOWER(COALESCE(fprof.street_address, '')) LIKE %s
            )
            """
        )
        where_params.extend([loc_kw] * 4)

    if not active_only and status_clean:
        if status_clean == "awarded":
            conditions.append(
                """
                EXISTS (
                    SELECT 1 FROM existing_grainrise_farmer_bidding_offers ao
                    WHERE ao.bidding_id = b.bidding_id
                      AND ao.offer_status = 'Accepted'
                )
                """
            )
        elif status_clean == "open":
            conditions.append(
                """
                (
                    b.bidding_status = 'open'
                    AND b.bidding_deadline_at > NOW()
                    AND NOT EXISTS (
                        SELECT 1 FROM existing_grainrise_farmer_bidding_offers ao
                        WHERE ao.bidding_id = b.bidding_id
                          AND ao.offer_status = 'Accepted'
                    )
                )
                """
            )
        elif status_clean == "expired":
            conditions.append(
                "(b.bidding_status = 'expired' OR (b.bidding_status = 'open' AND b.bidding_deadline_at <= NOW()))"
            )
        elif status_clean in {"closed", "cancelled"}:
            conditions.append("b.bidding_status = %s")
            where_params.append(status_clean)
        else:
            raise ValueError("Invalid bidding status.")

    bidding_deadline = _normalize_text(bidding_deadline)
    if bidding_deadline:
        conditions.append("DATE(b.bidding_deadline_at) = %s")
        where_params.append(bidding_deadline[:10])

    order_map = {
        "oldest": "b.created_at ASC, b.bidding_id ASC",
        "quantity_high": "b.quantity_open_kg DESC, b.created_at DESC",
        "quantity_low": "b.quantity_open_kg ASC, b.created_at DESC",
        "deadline": "b.bidding_deadline_at ASC, b.bidding_id ASC",
        "newest": "b.created_at DESC, b.bidding_id DESC",
    }
    order_by_sql = order_map.get(sort_key, order_map["newest"])

    query = f"""
        SELECT
            b.bidding_id,
            b.bidding_code,
            b.bidding_status,
            b.bidding_start_at,
            b.bidding_deadline_at,
            b.quantity_open_kg,
            b.minimum_price_per_kg,
            b.preferred_fulfillment_date,
            b.fulfillment_method,
            b.additional_terms,
            b.notes_to_buyers,
            b.created_at,
            -- Remaining quantity (open - accepted)
            GREATEST(
                b.quantity_open_kg - COALESCE(
                    (
                        SELECT SUM(o_acc.offered_quantity_kg)
                        FROM existing_grainrise_farmer_bidding_offers o_acc
                        WHERE o_acc.bidding_id = b.bidding_id
                          AND o_acc.offer_status = 'Accepted'
                    ),
                    0
                ),
                0
            ) AS remaining_quantity_kg,
            (
                SELECT COUNT(*)
                FROM existing_grainrise_farmer_bidding_offers o_cnt
                WHERE o_cnt.bidding_id = b.bidding_id
                  AND o_cnt.offer_status <> 'Withdrawn'
            ) AS offers_count,
            EXISTS(
                SELECT 1
                FROM existing_grainrise_farmer_bidding_offers o_acc2
                WHERE o_acc2.bidding_id = b.bidding_id
                  AND o_acc2.offer_status = 'Accepted'
            ) AS has_accepted_offer,
            -- Farmer & Farm
            fu.user_id AS farmer_user_id,
            CONCAT_WS(
                ' ',
                NULLIF(TRIM(fu.first_name), ''),
                NULLIF(TRIM(fu.middle_initial), ''),
                NULLIF(TRIM(fu.last_name), ''),
                NULLIF(TRIM(fu.suffix), '')
            ) AS farmer_name,
            fprof.farm_profile_id,
            fprof.farm_lot_name,
            fprof.street_address AS farm_street_address,
            fu.barangay AS farm_barangay,
            fprof.municipality AS farm_municipality,
            fprof.province AS farm_province,
            fprof.postal_code AS farm_postal_code,
            -- Farmer Product
            fp.farm_product_id,
            fp.product_code,
            fp.product_image,
            fp.product_type,
            fp.rice_variety,
            fp.product_grade,
            fp.product_description,
            fp.stock_quantity_kg,
            fp.harvest_acquisition_date,
            -- Miller's latest non-withdrawn (or latest) own offer
            own_offer.bidding_offer_id AS own_offer_id,
            own_offer.offer_code AS own_offer_code,
            own_offer.offer_status AS own_offer_status,
            own_offer.offered_price_per_kg AS own_offered_price_per_kg,
            own_offer.offered_quantity_kg AS own_offered_quantity_kg,
            own_offer.supplier_profile_id AS own_offer_supplier_profile_id,
            own_sp.business_name AS own_offer_branch_name
        FROM existing_grainrise_farmer_open_biddings b
        INNER JOIN farm_profile fprof ON fprof.farm_profile_id = b.farm_profile_id
        INNER JOIN users fu ON fu.user_id = fprof.user_id
        INNER JOIN existing_grainrise_farmer_products fp ON fp.farm_product_id = b.farm_product_id
        LEFT JOIN existing_grainrise_farmer_bidding_offers own_offer
            ON own_offer.bidding_offer_id = (
                SELECT o2.bidding_offer_id
                FROM existing_grainrise_farmer_bidding_offers o2
                {own_offer_join_sql}
                ORDER BY
                    CASE o2.offer_status
                        WHEN 'Accepted' THEN 0
                        WHEN 'Pending' THEN 1
                        WHEN 'Declined' THEN 2
                        ELSE 3
                    END ASC,
                    o2.created_at DESC
                LIMIT 1
            )
        LEFT JOIN supplier_profiles own_sp ON own_sp.supplier_profile_id = own_offer.supplier_profile_id
        WHERE {" AND ".join(conditions)}
        ORDER BY {order_by_sql}
    """

    with connection.cursor() as cursor:
        cursor.execute(query, own_offer_params + where_params)
        rows = _rows_to_dicts(cursor)

    results = []
    for r in rows:
        raw_bid_status = str(r.get("bidding_status") or "open").strip().lower()
        deadline_val = r.get("bidding_deadline_at")
        is_past_deadline = False
        if deadline_val:
            now_naive = timezone.localtime(timezone.now()).replace(tzinfo=None)
            dl_naive = deadline_val.replace(tzinfo=None) if getattr(deadline_val, "tzinfo", None) else deadline_val
            is_past_deadline = dl_naive <= now_naive
        if r.get("has_accepted_offer"):
            display_bid_status = "awarded"
        elif raw_bid_status == "open" and is_past_deadline:
            display_bid_status = "expired"
        else:
            display_bid_status = raw_bid_status
        own_status = _normalize_status_key(r.get("own_offer_status")) if r.get("own_offer_id") else None

        farm_mun = _normalize_text(r.get("farm_municipality")).lower()
        farm_prov = _normalize_text(r.get("farm_province")).lower()
        if miller_municipality and farm_mun == miller_municipality and miller_province and farm_prov == miller_province:
            proximity_rank = 0
        elif miller_province and farm_prov == miller_province:
            proximity_rank = 1
        else:
            proximity_rank = 2

        results.append(
            {
                "bidding_id": r["bidding_id"],
                "bidding_code": r["bidding_code"],
                "bidding_status": display_bid_status,
                "raw_bidding_status": raw_bid_status,
                "bidding_start_date": _serialize_val(r.get("bidding_start_at") or r.get("created_at")),
                "bidding_deadline": _serialize_val(r.get("bidding_deadline_at")),
                "quantity_open_for_bidding_kg": _serialize_val(r.get("quantity_open_kg")),
                "remaining_quantity_kg": _serialize_val(r.get("remaining_quantity_kg")),
                "minimum_acceptable_price_per_kg": _serialize_val(r.get("minimum_price_per_kg")),
                "expected_availability_date": _serialize_val(r.get("harvest_acquisition_date") or r.get("preferred_fulfillment_date")),
                "preferred_fulfillment_date": _serialize_val(r.get("preferred_fulfillment_date")),
                "fulfillment_method": _normalize_fulfillment_method_key(r.get("fulfillment_method")),
                "raw_fulfillment_method": r.get("fulfillment_method") or "Buyer Pickup",
                "offers_count": int(r.get("offers_count") or 0),
                "farmer_user_id": r["farmer_user_id"],
                "farmer_name": _normalize_text(r.get("farmer_name")) or "Farmer",
                "farm_id": r["farm_profile_id"],
                "farm_profile_id": r["farm_profile_id"],
                "farm_name": _normalize_text(r.get("farm_lot_name")) or "Registered Farm",
                "farm_street_address": r.get("farm_street_address") or "",
                "farm_barangay": r.get("farm_barangay") or "",
                "farm_municipality": r.get("farm_municipality") or "",
                "farm_province": r.get("farm_province") or "",
                "farm_postal_code": r.get("farm_postal_code") or "",
                "farm_product_id": r["farm_product_id"],
                "product_code": r.get("product_code") or "—",
                "product_image": resolve_media_url(r.get("product_image")),
                "product_type": _normalize_product_type_key(r.get("product_type")),
                "raw_product_type": r.get("product_type") or "Unmilled Palay",
                "rice_variety": r.get("rice_variety") or "—",
                "product_grade": r.get("product_grade") or "",
                "product_description": r.get("product_description") or "",
                "available_quantity_kg": _serialize_val(r.get("stock_quantity_kg")),
                "own_offer_id": r.get("own_offer_id"),
                "own_offer_code": r.get("own_offer_code"),
                "own_offer_status": own_status,
                "own_offered_price_per_kg": _serialize_val(r.get("own_offered_price_per_kg")),
                "own_offered_quantity_kg": _serialize_val(r.get("own_offered_quantity_kg")),
                "own_offer_supplier_profile_id": r.get("own_offer_supplier_profile_id"),
                "own_offer_branch_name": r.get("own_offer_branch_name") or "",
                "proximity_rank": proximity_rank,
            }
        )

    if sort_key == "nearest":
        results.sort(key=lambda item: (item["proximity_rank"], item.get("bidding_deadline") or "9999"))

    return results


def get_miller_bidding_details(supplier_profile_id, bidding_id, *, miller_user_id=None):
    bidding_id = _normalize_id(bidding_id, "bidding ID")
    if miller_user_id is not None:
        branch_ids, _ = resolve_authorized_branch_ids(miller_user_id)
    else:
        branch_ids = [_normalize_id(supplier_profile_id, "Miller Profile ID")]

    placeholders = ", ".join(["%s"] * len(branch_ids))

    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT
                b.bidding_id,
                b.bidding_code,
                b.bidding_status,
                b.bidding_start_at,
                b.bidding_deadline_at,
                b.quantity_open_kg,
                b.minimum_price_per_kg,
                b.preferred_fulfillment_date,
                b.fulfillment_method,
                b.additional_terms,
                b.notes_to_buyers,
                b.created_at,
                GREATEST(
                    b.quantity_open_kg - COALESCE(
                        (
                            SELECT SUM(o_acc.offered_quantity_kg)
                            FROM existing_grainrise_farmer_bidding_offers o_acc
                            WHERE o_acc.bidding_id = b.bidding_id
                              AND o_acc.offer_status = 'Accepted'
                        ),
                        0
                    ),
                    0
                ) AS remaining_quantity_kg,
                EXISTS(
                    SELECT 1
                    FROM existing_grainrise_farmer_bidding_offers o_acc2
                    WHERE o_acc2.bidding_id = b.bidding_id
                      AND o_acc2.offer_status = 'Accepted'
                ) AS has_accepted_offer,
                -- Farmer & Farm
                fu.user_id AS farmer_user_id,
                CONCAT_WS(
                    ' ',
                    NULLIF(TRIM(fu.first_name), ''),
                    NULLIF(TRIM(fu.middle_initial), ''),
                    NULLIF(TRIM(fu.last_name), ''),
                    NULLIF(TRIM(fu.suffix), '')
                ) AS farmer_name,
                fu.email AS farmer_email,
                fu.contact_number AS farmer_contact_number,
                fprof.farm_profile_id,
                fprof.farm_lot_name,
                fprof.street_address AS farm_street_address,
                fu.barangay AS farm_barangay,
                fprof.municipality AS farm_municipality,
                fprof.province AS farm_province,
                fprof.postal_code AS farm_postal_code,
                -- Product
                fp.farm_product_id,
                fp.product_code,
                fp.product_image,
                fp.product_type,
                fp.rice_variety,
                fp.product_grade,
                fp.product_description,
                fp.stock_quantity_kg,
                fp.harvest_acquisition_date,
                -- Own Offer
                own_offer.bidding_offer_id AS own_offer_id,
                own_offer.offer_code AS own_offer_code,
                own_offer.offer_status AS own_offer_status,
                own_offer.offered_price_per_kg,
                own_offer.offered_quantity_kg,
                own_offer.proposed_fulfillment_date,
                own_offer.fulfillment_method AS own_offer_fulfillment_method,
                own_offer.proposed_terms,
                own_offer.additional_notes AS additional_notes_to_farmer,
                own_offer.withdrawal_reason AS own_offer_withdrawal_reason,
                own_offer.created_at AS own_offer_date,
                own_offer.updated_at AS own_offer_updated_at,
                own_offer.supplier_profile_id AS own_offer_supplier_profile_id,
                own_sp.business_name AS own_offer_branch_name
            FROM existing_grainrise_farmer_open_biddings b
            INNER JOIN farm_profile fprof ON fprof.farm_profile_id = b.farm_profile_id
            INNER JOIN users fu ON fu.user_id = fprof.user_id
            INNER JOIN existing_grainrise_farmer_products fp ON fp.farm_product_id = b.farm_product_id
            LEFT JOIN existing_grainrise_farmer_bidding_offers own_offer
                ON own_offer.bidding_offer_id = (
                    SELECT o2.bidding_offer_id
                    FROM existing_grainrise_farmer_bidding_offers o2
                    WHERE o2.bidding_id = b.bidding_id
                      AND o2.supplier_profile_id IN ({placeholders})
                    ORDER BY
                        CASE o2.offer_status
                            WHEN 'Accepted' THEN 0
                            WHEN 'Pending' THEN 1
                            WHEN 'Declined' THEN 2
                            ELSE 3
                        END ASC,
                        o2.created_at DESC
                    LIMIT 1
                )
            LEFT JOIN supplier_profiles own_sp ON own_sp.supplier_profile_id = own_offer.supplier_profile_id
            WHERE b.bidding_id = %s
              AND (
                  (
                      b.bidding_status = 'open'
                      AND b.bidding_deadline_at > NOW()
                  )
                  OR own_offer.bidding_offer_id IS NOT NULL
              )
            LIMIT 1
            """,
            branch_ids + [bidding_id],
        )
        r = _row_to_dict(cursor)
        if r is None:
            return None

        # Limited competing offers: business name, location, and offered price ONLY.
        cursor.execute(
            f"""
            SELECT
                o.bidding_offer_id AS offer_id,
                sp.business_name,
                sp.organization_name,
                sp.municipality AS business_municipality,
                sp.province AS business_province,
                o.offered_price_per_kg AS offered_buying_price_per_kg,
                (o.supplier_profile_id IN ({placeholders})) AS is_own_offer
            FROM existing_grainrise_farmer_bidding_offers o
            INNER JOIN supplier_profiles sp ON sp.supplier_profile_id = o.supplier_profile_id
            WHERE o.bidding_id = %s
              AND o.offer_status <> 'Withdrawn'
            ORDER BY o.offered_price_per_kg DESC, o.created_at ASC
            """,
            branch_ids + [bidding_id],
        )
        competing_raw = _rows_to_dicts(cursor)

    competing_offers = [
        {
            "offer_id": co["offer_id"],
            "business_name": co.get("business_name") or "",
            "organization_name": co.get("organization_name") or "",
            "business_municipality": co.get("business_municipality") or "",
            "business_province": co.get("business_province") or "",
            "offered_buying_price_per_kg": _serialize_val(co.get("offered_buying_price_per_kg")),
            "is_own_offer": bool(co.get("is_own_offer")),
        }
        for co in competing_raw
    ]

    raw_bid_status = str(r.get("bidding_status") or "open").strip().lower()
    display_bid_status = "awarded" if (raw_bid_status == "closed" and r.get("has_accepted_offer")) else raw_bid_status

    own_offer_id = r.get("own_offer_id")
    own_qty = _serialize_val(r.get("offered_quantity_kg")) or 0.0
    own_price = _serialize_val(r.get("offered_price_per_kg")) or 0.0
    own_sig_raw = get_offer_signature_url(own_offer_id) if own_offer_id else None
    own_sig_info = resolve_signature_info(
        own_sig_raw,
        (r.get("own_offer_updated_at") or r.get("own_offer_date")) if own_offer_id else None,
    )

    bidding = {
        "bidding_id": r["bidding_id"],
        "bidding_code": r["bidding_code"],
        "bidding_status": display_bid_status,
        "raw_bidding_status": raw_bid_status,
        "bidding_start_date": _serialize_val(r.get("bidding_start_at") or r.get("created_at")),
        "bidding_deadline": _serialize_val(r.get("bidding_deadline_at")),
        "quantity_open_for_bidding_kg": _serialize_val(r.get("quantity_open_kg")),
        "remaining_quantity_kg": _serialize_val(r.get("remaining_quantity_kg")),
        "minimum_acceptable_price_per_kg": _serialize_val(r.get("minimum_price_per_kg")),
        "expected_availability_date": _serialize_val(r.get("harvest_acquisition_date") or r.get("preferred_fulfillment_date")),
        "preferred_fulfillment_date": _serialize_val(r.get("preferred_fulfillment_date")),
        "fulfillment_method": _normalize_fulfillment_method_key(r.get("fulfillment_method")),
        "raw_fulfillment_method": r.get("fulfillment_method") or "Buyer Pickup",
        "additional_terms": r.get("additional_terms") or "",
        "notes_to_millers": r.get("notes_to_buyers") or "",
        "notes_to_buyers": r.get("notes_to_buyers") or "",
        "farmer_user_id": r["farmer_user_id"],
        "farmer_name": _normalize_text(r.get("farmer_name")) or "Farmer",
        "farmer_email": r.get("farmer_email") or "",
        "farmer_contact_number": r.get("farmer_contact_number") or "",
        "farm_id": r["farm_profile_id"],
        "farm_profile_id": r["farm_profile_id"],
        "farm_name": _normalize_text(r.get("farm_lot_name")) or "Registered Farm",
        "farm_street_address": r.get("farm_street_address") or "",
        "farm_barangay": r.get("farm_barangay") or "",
        "farm_municipality": r.get("farm_municipality") or "",
        "farm_province": r.get("farm_province") or "",
        "farm_postal_code": r.get("farm_postal_code") or "",
        "farm_product_id": r["farm_product_id"],
        "product_code": r.get("product_code") or "—",
        "product_image": resolve_media_url(r.get("product_image")),
        "product_type": _normalize_product_type_key(r.get("product_type")),
        "raw_product_type": r.get("product_type") or "Unmilled Palay",
        "rice_variety": r.get("rice_variety") or "—",
        "product_grade": r.get("product_grade") or "",
        "product_description": r.get("product_description") or "",
        "available_quantity_kg": _serialize_val(r.get("stock_quantity_kg")),
        "own_offer_id": own_offer_id,
        "own_offer_code": r.get("own_offer_code"),
        "own_offer_status": _normalize_status_key(r.get("own_offer_status")) if own_offer_id else None,
        "offered_buying_price_per_kg": own_price if own_offer_id else None,
        "offered_quantity_kg": own_qty if own_offer_id else None,
        "estimated_offer_value": round(own_qty * own_price, 2) if own_offer_id else None,
        "proposed_fulfillment_date": _serialize_val(r.get("proposed_fulfillment_date")),
        "own_offer_fulfillment_method": (
            _normalize_fulfillment_method_key(r.get("own_offer_fulfillment_method"))
            if own_offer_id
            else None
        ),
        "proposed_terms": r.get("proposed_terms") or "",
        "additional_notes_to_farmer": r.get("additional_notes_to_farmer") or "",
        "own_offer_withdrawal_reason": r.get("own_offer_withdrawal_reason") or "",
        "miller_signature_path": own_sig_info["url"],
        "miller_signature": own_sig_info["url"],
        "miller_signature_status": own_sig_info["status"],
        "miller_signed_at": own_sig_info["signed_at"],
        "own_offer_date": _serialize_val(r.get("own_offer_date")),
        "own_offer_supplier_profile_id": r.get("own_offer_supplier_profile_id"),
        "own_offer_branch_name": r.get("own_offer_branch_name") or "",
    }

    return {
        "bidding": bidding,
        "competing_offers": competing_offers,
    }


# ============================================================
# SEGMENT 2: POSTINGS & GROUPED APPLICATIONS
# ============================================================

def _format_posting_row(r):
    clean_terms, notes, pickup_loc = parse_opportunity_terms(r.get("proposed_terms"))
    fulfillment_method_key = _normalize_fulfillment_method_key(r.get("fulfillment_method"))

    if fulfillment_method_key == "buyer_pickup" and pickup_loc:
        f_street = pickup_loc.get("street") or r.get("sp_street_address") or ""
        f_barangay = pickup_loc.get("barangay") or r.get("sp_barangay") or ""
        f_mun = pickup_loc.get("municipality") or r.get("sp_municipality") or ""
        f_prov = pickup_loc.get("province") or r.get("sp_province") or ""
        f_postal = pickup_loc.get("postal") or r.get("sp_postal_code") or ""
    else:
        f_street = r.get("sp_street_address") or ""
        f_barangay = r.get("sp_barangay") or ""
        f_mun = r.get("sp_municipality") or ""
        f_prov = r.get("sp_province") or ""
        f_postal = r.get("sp_postal_code") or ""

    req_qty = _serialize_val(r.get("required_quantity_kg")) or 0.0
    approved_qty = _serialize_val(r.get("approved_quantity_kg")) or 0.0
    apps_count = int(r.get("applications_received") or 0)
    status = str(r.get("opportunity_status") or "open").strip().lower()

    return {
        "posting_id": r["opportunity_id"],
        "opportunity_id": r["opportunity_id"],
        "posting_code": r["opportunity_code"],
        "opportunity_code": r["opportunity_code"],
        "supplier_profile_id": r["supplier_profile_id"],
        "business_name": r.get("business_name") or "",
        "organization_name": r.get("organization_name") or "",
        "posting_status": status,
        "opportunity_status": status,
        "posting_date": _serialize_val(r.get("created_at")),
        "created_at": _serialize_val(r.get("created_at")),
        "updated_at": _serialize_val(r.get("updated_at")),
        "application_deadline": _serialize_val(r.get("application_deadline")),
        "product_type": _normalize_product_type_key(r.get("product_type")),
        "raw_product_type": r.get("product_type") or "Unmilled Palay",
        "rice_variety": r.get("rice_variety") or "",
        "product_image": resolve_media_url(r.get("product_image")),
        "product_description": r.get("product_description") or "",
        "product_grade": r.get("product_grade") or "",
        "required_quantity_kg": req_qty,
        "approved_quantity_kg": approved_qty,
        "remaining_quantity_kg": max(0.0, round(req_qty - approved_qty, 3)),
        "buying_price_per_kg": _serialize_val(r.get("buying_price_per_kg")),
        "required_fulfillment_date": _serialize_val(r.get("required_fulfillment_date")),
        "partial_quantity_allowed": bool(r.get("partial_quantity_allowed")),
        "price_negotiation_allowed": bool(r.get("price_negotiation_allowed")),
        "fulfillment_method": fulfillment_method_key,
        "raw_fulfillment_method": r.get("fulfillment_method") or "Buyer Pickup",
        "fulfillment_street_address": f_street,
        "fulfillment_barangay": f_barangay,
        "fulfillment_municipality": f_mun,
        "fulfillment_province": f_prov,
        "fulfillment_postal_code": f_postal,
        "proposed_deal_terms": clean_terms,
        "proposed_terms": clean_terms,
        "additional_notes_to_farmers": notes,
        "applications_received": apps_count,
        "pending_applications_count": int(r.get("pending_applications_count") or 0),
        "can_edit": status == "open" and apps_count == 0,
        "can_close": status == "open",
    }


def list_miller_postings(
    supplier_profile_id,
    *,
    miller_user_id=None,
    branch_id="",
    search="",
    posting_status="",
    product_type="",
    rice_variety="",
    year="",
    month="",
    sort_by="newest",
):
    if miller_user_id is not None and not branch_id:
        conditions = ["sp.user_id = %s"]
        params = [_normalize_id(miller_user_id, "Miller User ID")]
    elif miller_user_id is not None:
        branch_ids, _ = resolve_authorized_branch_ids(miller_user_id, branch_id)
        placeholders = ", ".join(["%s"] * len(branch_ids))
        conditions = [f"o.supplier_profile_id IN ({placeholders})"]
        params = list(branch_ids)
    else:
        branch_ids = [_normalize_id(supplier_profile_id, "Miller Profile ID")]
        placeholders = ", ".join(["%s"] * len(branch_ids))
        conditions = [f"o.supplier_profile_id IN ({placeholders})"]
        params = list(branch_ids)

    search = _normalize_text(search)
    if search:
        kw = f"%{search.lower()}%"
        conditions.append(
            """
            (
                LOWER(o.opportunity_code) LIKE %s
                OR LOWER(o.rice_variety) LIKE %s
                OR LOWER(COALESCE(o.product_description, '')) LIKE %s
                OR LOWER(COALESCE(o.product_grade, '')) LIKE %s
                OR LOWER(COALESCE(sp.business_name, '')) LIKE %s
            )
            """
        )
        params.extend([kw] * 5)

    status_clean = _normalize_text(posting_status).lower()
    if status_clean:
        if status_clean not in {"open", "closed", "cancelled", "expired"}:
            raise ValueError("Invalid posting status.")
        conditions.append("o.opportunity_status = %s")
        params.append(status_clean)

    product_type_db = _normalize_product_type_db(product_type)
    if product_type_db:
        conditions.append("o.product_type = %s")
        params.append(product_type_db)

    rice_variety = _normalize_text(rice_variety)
    if rice_variety:
        conditions.append("LOWER(o.rice_variety) LIKE %s")
        params.append(f"%{rice_variety.lower()}%")

    if year:
        year_int = _normalize_id(year, "year")
        conditions.append("YEAR(o.created_at) = %s")
        params.append(year_int)

    month_int = _normalize_month(month)
    if month_int:
        conditions.append("MONTH(o.created_at) = %s")
        params.append(month_int)

    sort_key = _normalize_text(sort_by).lower() or "newest"
    order_map = {
        "oldest": "o.created_at ASC, o.opportunity_id ASC",
        "fulfillment": "o.required_fulfillment_date ASC, o.opportunity_id DESC",
        "newest": "o.created_at DESC, o.opportunity_id DESC",
    }
    order_by_sql = order_map.get(sort_key, order_map["newest"])

    query = f"""
        SELECT
            o.opportunity_id,
            o.supplier_profile_id,
            o.opportunity_code,
            o.product_type,
            o.rice_variety,
            o.product_description,
            o.product_image,
            o.product_grade,
            o.required_quantity_kg,
            o.buying_price_per_kg,
            o.required_fulfillment_date,
            o.fulfillment_method,
            o.partial_quantity_allowed,
            o.price_negotiation_allowed,
            o.proposed_terms,
            o.application_deadline,
            o.opportunity_status,
            o.created_at,
            o.updated_at,
            sp.business_name,
            sp.organization_name,
            sp.street_address AS sp_street_address,
            sp.barangay AS sp_barangay,
            sp.municipality AS sp_municipality,
            sp.province AS sp_province,
            sp.postal_code AS sp_postal_code,
            (
                SELECT COUNT(*)
                FROM existing_grainrise_farmer_contract_applications a
                WHERE a.opportunity_id = o.opportunity_id
            ) AS applications_received,
            (
                SELECT COUNT(*)
                FROM existing_grainrise_farmer_contract_applications a_p
                WHERE a_p.opportunity_id = o.opportunity_id
                  AND a_p.application_status IN ('Pending', 'Under Review')
            ) AS pending_applications_count,
            COALESCE(
                (
                    SELECT SUM(a_ap.committed_quantity_kg)
                    FROM existing_grainrise_farmer_contract_applications a_ap
                    WHERE a_ap.opportunity_id = o.opportunity_id
                      AND a_ap.application_status = 'Approved'
                ),
                0
            ) AS approved_quantity_kg
        FROM existing_grainrise_farmer_contract_opportunities o
        INNER JOIN supplier_profiles sp ON sp.supplier_profile_id = o.supplier_profile_id
        WHERE {" AND ".join(conditions)}
        ORDER BY {order_by_sql}
    """

    with connection.cursor() as cursor:
        cursor.execute(query, params)
        rows = _rows_to_dicts(cursor)

    return [_format_posting_row(r) for r in rows]


def get_miller_posting_details(
    supplier_profile_id,
    posting_id,
    *,
    miller_user_id=None,
    search="",
    application_status="",
    farmer_location="",
    sort_by="newest",
):
    posting_id = _normalize_id(posting_id, "Posting ID")
    if miller_user_id is not None:
        owner_clause = "sp.user_id = %s"
        owner_params = [_normalize_id(miller_user_id, "Miller User ID")]
    else:
        owner_clause = "o.supplier_profile_id = %s"
        owner_params = [_normalize_id(supplier_profile_id, "Miller Profile ID")]

    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT
                o.opportunity_id,
                o.supplier_profile_id,
                o.opportunity_code,
                o.product_type,
                o.rice_variety,
                o.product_description,
                o.product_image,
                o.product_grade,
                o.required_quantity_kg,
                o.buying_price_per_kg,
                o.required_fulfillment_date,
                o.fulfillment_method,
                o.partial_quantity_allowed,
                o.price_negotiation_allowed,
                o.proposed_terms,
                o.application_deadline,
                o.opportunity_status,
                o.created_at,
                o.updated_at,
                sp.business_name,
                sp.organization_name,
                sp.street_address AS sp_street_address,
                sp.barangay AS sp_barangay,
                sp.municipality AS sp_municipality,
                sp.province AS sp_province,
                sp.postal_code AS sp_postal_code,
                (
                    SELECT COUNT(*)
                    FROM existing_grainrise_farmer_contract_applications a
                    WHERE a.opportunity_id = o.opportunity_id
                ) AS applications_received,
                (
                    SELECT COUNT(*)
                    FROM existing_grainrise_farmer_contract_applications a_p
                    WHERE a_p.opportunity_id = o.opportunity_id
                      AND a_p.application_status IN ('Pending', 'Under Review')
                ) AS pending_applications_count,
                COALESCE(
                    (
                        SELECT SUM(a_ap.committed_quantity_kg)
                        FROM existing_grainrise_farmer_contract_applications a_ap
                        WHERE a_ap.opportunity_id = o.opportunity_id
                          AND a_ap.application_status = 'Approved'
                    ),
                    0
                ) AS approved_quantity_kg
            FROM existing_grainrise_farmer_contract_opportunities o
            INNER JOIN supplier_profiles sp ON sp.supplier_profile_id = o.supplier_profile_id
            WHERE o.opportunity_id = %s
              AND {owner_clause}
            LIMIT 1
            """,
            [posting_id] + owner_params,
        )
        posting_row = _row_to_dict(cursor)
        if not posting_row:
            return None

        # Grouped Farmer Applications for this specific Posting
        app_conditions = ["a.opportunity_id = %s"]
        app_params = [posting_id]

        search = _normalize_text(search)
        if search:
            kw = f"%{search.lower()}%"
            app_conditions.append(
                """
                (
                    LOWER(a.application_code) LIKE %s
                    OR LOWER(COALESCE(fprof.farm_lot_name, '')) LIKE %s
                    OR LOWER(COALESCE(fu.first_name, '')) LIKE %s
                    OR LOWER(COALESCE(fu.last_name, '')) LIKE %s
                    OR LOWER(CONCAT_WS(' ', fu.first_name, fu.last_name)) LIKE %s
                    OR LOWER(COALESCE(fp.rice_variety, '')) LIKE %s
                )
                """
            )
            app_params.extend([kw] * 6)

        app_status_clean = _normalize_text(application_status).lower()
        if app_status_clean:
            status_map = {
                "pending": "Pending",
                "under_review": "Under Review",
                "approved": "Approved",
                "declined": "Declined",
                "cancelled": "Cancelled",
            }
            if app_status_clean not in status_map:
                raise ValueError("Invalid application status.")
            app_conditions.append("a.application_status = %s")
            app_params.append(status_map[app_status_clean])

        farmer_location = _normalize_text(farmer_location)
        if farmer_location:
            loc_kw = f"%{farmer_location.lower()}%"
            app_conditions.append(
                """
                (
                    LOWER(COALESCE(fprof.province, '')) LIKE %s
                    OR LOWER(COALESCE(fprof.municipality, '')) LIKE %s
                    OR LOWER(COALESCE(fu.barangay, '')) LIKE %s
                )
                """
            )
            app_params.extend([loc_kw] * 3)

        sort_key = _normalize_text(sort_by).lower() or "newest"
        app_order_map = {
            "oldest": "a.created_at ASC, a.application_id ASC",
            "quantity_high": "a.committed_quantity_kg DESC, a.created_at DESC",
            "quantity_low": "a.committed_quantity_kg ASC, a.created_at DESC",
            "availability": "a.expected_availability_date ASC, a.created_at ASC",
            "newest": "a.created_at DESC, a.application_id DESC",
        }
        app_order_sql = app_order_map.get(sort_key, app_order_map["newest"])

        cursor.execute(
            f"""
            SELECT
                a.application_id,
                a.application_code,
                a.opportunity_id,
                a.farm_profile_id,
                a.farm_product_id,
                a.committed_quantity_kg,
                a.proposed_selling_price_per_kg,
                a.expected_availability_date,
                a.proposed_terms,
                a.additional_notes,
                a.farmer_signature,
                a.farmer_signed_at,
                a.application_status,
                a.cancellation_reason,
                a.cancelled_at,
                a.created_at,
                a.updated_at,
                fu.user_id AS farmer_user_id,
                CONCAT_WS(
                    ' ',
                    NULLIF(TRIM(fu.first_name), ''),
                    NULLIF(TRIM(fu.middle_initial), ''),
                    NULLIF(TRIM(fu.last_name), ''),
                    NULLIF(TRIM(fu.suffix), '')
                ) AS farmer_name,
                fu.email AS farmer_email,
                fu.contact_number AS farmer_contact_number,
                fu.barangay AS farm_barangay,
                fprof.farm_lot_name,
                fprof.street_address AS farm_street_address,
                fprof.municipality AS farm_municipality,
                fprof.province AS farm_province,
                fprof.postal_code AS farm_postal_code,
                fp.product_code,
                fp.product_type,
                fp.rice_variety,
                fp.product_grade,
                fp.product_image,
                fp.stock_quantity_kg
            FROM existing_grainrise_farmer_contract_applications a
            INNER JOIN farm_profile fprof ON fprof.farm_profile_id = a.farm_profile_id
            INNER JOIN users fu ON fu.user_id = fprof.user_id
            LEFT JOIN existing_grainrise_farmer_products fp ON fp.farm_product_id = a.farm_product_id
            WHERE {" AND ".join(app_conditions)}
            ORDER BY {app_order_sql}
            """,
            app_params,
        )
        app_rows = _rows_to_dicts(cursor)

    applications = []
    for a in app_rows:
        norm_status = _normalize_status_key(a.get("application_status"))
        app_sig_info = resolve_signature_info(a.get("farmer_signature"), a.get("farmer_signed_at"))
        applications.append(
            {
                "application_id": a["application_id"],
                "application_code": a["application_code"],
                "posting_id": a["opportunity_id"],
                "opportunity_id": a["opportunity_id"],
                "farm_profile_id": a["farm_profile_id"],
                "farm_product_id": a["farm_product_id"],
                "farmer_user_id": a["farmer_user_id"],
                "farmer_name": _normalize_text(a.get("farmer_name")) or "Farmer",
                "farmer_email": a.get("farmer_email") or "",
                "farmer_contact_number": a.get("farmer_contact_number") or "",
                "farm_name": _normalize_text(a.get("farm_lot_name")) or "Registered Farm",
                "farm_street_address": a.get("farm_street_address") or "",
                "farm_barangay": a.get("farm_barangay") or "",
                "farm_municipality": a.get("farm_municipality") or "",
                "farm_province": a.get("farm_province") or "",
                "farm_postal_code": a.get("farm_postal_code") or "",
                "product_code": a.get("product_code") or "—",
                "product_type": _normalize_product_type_key(a.get("product_type")),
                "rice_variety": a.get("rice_variety") or "—",
                "product_grade": a.get("product_grade") or "",
                "product_image": resolve_media_url(a.get("product_image")),
                "stock_quantity_kg": _serialize_val(a.get("stock_quantity_kg")),
                "quantity_to_commit_kg": _serialize_val(a.get("committed_quantity_kg")),
                "committed_quantity_kg": _serialize_val(a.get("committed_quantity_kg")),
                "proposed_selling_price_per_kg": _serialize_val(a.get("proposed_selling_price_per_kg")),
                "expected_availability_date": _serialize_val(a.get("expected_availability_date")),
                "application_date": _serialize_val(a.get("created_at")),
                "created_at": _serialize_val(a.get("created_at")),
                "application_status": norm_status,
                "raw_status": a.get("application_status"),
                "additional_notes_to_miller": a.get("additional_notes") or "",
                "additional_notes": a.get("additional_notes") or "",
                "farmer_signature_path": app_sig_info["url"],
                "farmer_signature": app_sig_info["url"],
                "farmer_signature_status": app_sig_info["status"],
                "farmer_signed_at": app_sig_info["signed_at"],
                "decline_reason": a.get("cancellation_reason") if norm_status == "declined" else None,
                "cancellation_reason": a.get("cancellation_reason"),
            }
        )

    return {
        "posting": _format_posting_row(posting_row),
        "applications": applications,
    }


def get_miller_application_details(supplier_profile_id, application_id, *, miller_user_id=None):
    application_id = _normalize_id(application_id, "Application ID")
    if miller_user_id is not None:
        owner_clause = "sp.user_id = %s"
        owner_params = [_normalize_id(miller_user_id, "Miller User ID")]
    else:
        owner_clause = "o.supplier_profile_id = %s"
        owner_params = [_normalize_id(supplier_profile_id, "Miller Profile ID")]

    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT
                a.application_id,
                a.application_code,
                a.opportunity_id,
                a.farm_profile_id,
                a.farm_product_id,
                a.committed_quantity_kg,
                a.proposed_selling_price_per_kg,
                a.expected_availability_date,
                a.proposed_terms,
                a.additional_notes,
                a.farmer_signature,
                a.farmer_signed_at,
                a.application_status,
                a.cancellation_reason,
                a.cancelled_at,
                a.created_at,
                a.updated_at,
                -- Posting / Opportunity
                o.opportunity_code,
                o.supplier_profile_id,
                o.product_type AS opp_product_type,
                o.rice_variety AS opp_rice_variety,
                o.product_grade AS opp_product_grade,
                o.required_quantity_kg,
                o.buying_price_per_kg,
                o.required_fulfillment_date,
                o.fulfillment_method,
                o.partial_quantity_allowed,
                o.price_negotiation_allowed,
                o.proposed_terms AS opp_proposed_terms,
                o.opportunity_status,
                sp.business_name,
                -- Farmer & Farm
                fu.user_id AS farmer_user_id,
                CONCAT_WS(
                    ' ',
                    NULLIF(TRIM(fu.first_name), ''),
                    NULLIF(TRIM(fu.middle_initial), ''),
                    NULLIF(TRIM(fu.last_name), ''),
                    NULLIF(TRIM(fu.suffix), '')
                ) AS farmer_name,
                fu.email AS farmer_email,
                fu.contact_number AS farmer_contact_number,
                fu.barangay AS farm_barangay,
                fprof.farm_lot_name,
                fprof.street_address AS farm_street_address,
                fprof.municipality AS farm_municipality,
                fprof.province AS farm_province,
                fprof.postal_code AS farm_postal_code,
                -- Farmer Inventory Product
                fp.product_code,
                fp.product_type,
                fp.rice_variety,
                fp.product_grade,
                fp.product_description,
                fp.product_image,
                fp.stock_quantity_kg,
                fp.harvest_acquisition_date
            FROM existing_grainrise_farmer_contract_applications a
            INNER JOIN existing_grainrise_farmer_contract_opportunities o ON o.opportunity_id = a.opportunity_id
            INNER JOIN supplier_profiles sp ON sp.supplier_profile_id = o.supplier_profile_id
            INNER JOIN farm_profile fprof ON fprof.farm_profile_id = a.farm_profile_id
            INNER JOIN users fu ON fu.user_id = fprof.user_id
            LEFT JOIN existing_grainrise_farmer_products fp ON fp.farm_product_id = a.farm_product_id
            WHERE a.application_id = %s
              AND {owner_clause}
            LIMIT 1
            """,
            [application_id] + owner_params,
        )
        r = _row_to_dict(cursor)

    if not r:
        return None

    norm_status = _normalize_status_key(r.get("application_status"))
    clean_opp_terms, _, _ = parse_opportunity_terms(r.get("opp_proposed_terms"))
    app_sig_info = resolve_signature_info(r.get("farmer_signature"), r.get("farmer_signed_at"))

    return {
        "application_id": r["application_id"],
        "application_code": r["application_code"],
        "posting_id": r["opportunity_id"],
        "opportunity_id": r["opportunity_id"],
        "posting_code": r["opportunity_code"],
        "opportunity_code": r["opportunity_code"],
        "supplier_profile_id": r["supplier_profile_id"],
        "business_name": r.get("business_name") or "",
        "posting_status": str(r.get("opportunity_status") or "open").lower(),
        "farm_profile_id": r["farm_profile_id"],
        "farm_product_id": r["farm_product_id"],
        "farmer_user_id": r["farmer_user_id"],
        "farmer_name": _normalize_text(r.get("farmer_name")) or "Farmer",
        "farmer_email": r.get("farmer_email") or "",
        "farmer_contact_number": r.get("farmer_contact_number") or "",
        "farm_name": _normalize_text(r.get("farm_lot_name")) or "Registered Farm",
        "farm_street_address": r.get("farm_street_address") or "",
        "farm_barangay": r.get("farm_barangay") or "",
        "farm_municipality": r.get("farm_municipality") or "",
        "farm_province": r.get("farm_province") or "",
        "farm_postal_code": r.get("farm_postal_code") or "",
        "product_code": r.get("product_code") or "—",
        "product_type": _normalize_product_type_key(r.get("product_type") or r.get("opp_product_type")),
        "raw_product_type": r.get("product_type") or r.get("opp_product_type") or "Unmilled Palay",
        "rice_variety": r.get("rice_variety") or r.get("opp_rice_variety") or "—",
        "product_grade": r.get("product_grade") or r.get("opp_product_grade") or "",
        "product_description": r.get("product_description") or "",
        "product_image": resolve_media_url(r.get("product_image")),
        "available_quantity_kg": _serialize_val(r.get("stock_quantity_kg")),
        "stock_quantity_kg": _serialize_val(r.get("stock_quantity_kg")),
        "harvest_acquisition_date": _serialize_val(r.get("harvest_acquisition_date")),
        "required_quantity_kg": _serialize_val(r.get("required_quantity_kg")),
        "buying_price_per_kg": _serialize_val(r.get("buying_price_per_kg")),
        "required_fulfillment_date": _serialize_val(r.get("required_fulfillment_date")),
        "fulfillment_method": _normalize_fulfillment_method_key(r.get("fulfillment_method")),
        "partial_quantity_allowed": bool(r.get("partial_quantity_allowed")),
        "price_negotiation_allowed": bool(r.get("price_negotiation_allowed")),
        "posting_terms": clean_opp_terms,
        "quantity_to_commit_kg": _serialize_val(r.get("committed_quantity_kg")),
        "committed_quantity_kg": _serialize_val(r.get("committed_quantity_kg")),
        "proposed_selling_price_per_kg": _serialize_val(r.get("proposed_selling_price_per_kg")),
        "expected_availability_date": _serialize_val(r.get("expected_availability_date")),
        "proposed_terms": r.get("proposed_terms") or "",
        "additional_notes_to_miller": r.get("additional_notes") or "",
        "additional_notes": r.get("additional_notes") or "",
        "farmer_signature_path": app_sig_info["url"],
        "farmer_signature": app_sig_info["url"],
        "farmer_signature_status": app_sig_info["status"],
        "farmer_signed_at": app_sig_info["signed_at"],
        "application_status": norm_status,
        "raw_status": r.get("application_status"),
        "application_date": _serialize_val(r.get("created_at")),
        "created_at": _serialize_val(r.get("created_at")),
        "decline_reason": r.get("cancellation_reason") if norm_status == "declined" else None,
        "declined_at": _serialize_val(r.get("cancelled_at")) if norm_status == "declined" else None,
        "cancellation_reason": r.get("cancellation_reason"),
    }


# ============================================================
# SEGMENT 3: CURRENT CONTRACTS
# ============================================================

def _format_contract_row(r, receivable=None):
    raw_status = str(r.get("contract_status") or "Active").strip()
    norm_status = _normalize_status_key(raw_status)
    raw_source = str(r.get("contract_source") or "Application").strip()
    source_key = "bidding_offer" if raw_source.lower() == "bidding offer" else "posting_application"

    qty = _serialize_val(r.get("contracted_quantity_kg")) or 0.0
    price = _serialize_val(r.get("agreed_price_per_kg")) or 0.0
    total_val = _serialize_val(r.get("total_contract_value"))
    if total_val is None:
        total_val = round(qty * price, 2)

    is_completed = norm_status == "completed"
    qty_fulfilled = qty if is_completed else 0.0
    qty_remaining = 0.0 if is_completed else qty

    farmer_sig_info = resolve_signature_info(r.get("farmer_signature"), r.get("farmer_signed_at"))
    miller_sig_info = resolve_signature_info(r.get("miller_signature"), r.get("miller_signed_at"))

    return {
        "contract_id": r["contract_id"],
        "contract_code": r["contract_code"],
        "contract_source": source_key,
        "raw_contract_source": raw_source,
        "application_id": r.get("application_id"),
        "bidding_offer_id": r.get("bidding_offer_id"),
        "supplier_profile_id": r["supplier_profile_id"],
        "business_name": r.get("business_name") or "",
        "organization_name": r.get("organization_name") or "",
        "farm_profile_id": r["farm_profile_id"],
        "farm_product_id": r["farm_product_id"],
        "farmer_user_id": r["farmer_user_id"],
        "farmer_name": _normalize_text(r.get("farmer_name")) or "Farmer",
        "farmer_email": r.get("farmer_email") or "",
        "farmer_contact_number": r.get("farmer_contact_number") or "",
        "farm_name": _normalize_text(r.get("farm_lot_name")) or "Registered Farm",
        "farm_street_address": r.get("farm_street_address") or "",
        "farm_barangay": r.get("farm_barangay") or "",
        "farm_municipality": r.get("farm_municipality") or "",
        "farm_province": r.get("farm_province") or "",
        "farm_postal_code": r.get("farm_postal_code") or "",
        "product_code": r.get("product_code") or "—",
        "product_type": _normalize_product_type_key(r.get("product_type")),
        "raw_product_type": r.get("product_type") or "Unmilled Palay",
        "rice_variety": r.get("rice_variety") or "—",
        "product_grade": r.get("product_grade") or "",
        "product_description": r.get("product_description") or "",
        "product_image": resolve_media_url(r.get("product_image")),
        "contracted_quantity_kg": qty,
        "quantity_fulfilled_kg": qty_fulfilled,
        "remaining_quantity_kg": qty_remaining,
        "agreed_price_per_kg": price,
        "total_contract_value": total_val,
        "contract_start_date": _serialize_val(r.get("contract_start_date")),
        "fulfillment_date": _serialize_val(r.get("fulfillment_date")),
        "fulfillment_method": _normalize_fulfillment_method_key(r.get("fulfillment_method")),
        "raw_fulfillment_method": r.get("fulfillment_method") or "Buyer Pickup",
        "fulfillment_location": r.get("fulfillment_location") or "",
        "fulfillment_status": "fulfilled" if is_completed else "pending",
        "agreed_terms": r.get("agreed_terms") or "",
        "farmer_signature_path": farmer_sig_info["url"],
        "farmer_signature": farmer_sig_info["url"],
        "farmer_signature_status": farmer_sig_info["status"],
        "farmer_signed_at": farmer_sig_info["signed_at"],
        "miller_signature_path": miller_sig_info["url"],
        "miller_signature": miller_sig_info["url"],
        "miller_signature_status": miller_sig_info["status"],
        "miller_signed_at": miller_sig_info["signed_at"],
        "contract_status": norm_status,
        "raw_contract_status": raw_status,
        "void_reason": r.get("void_reason"),
        "voided_at": _serialize_val(r.get("voided_at")),
        "created_at": _serialize_val(r.get("created_at")),
        "updated_at": _serialize_val(r.get("updated_at")),
        "receivable_inbound_order_id": receivable["inbound_order_id"] if receivable else None,
        "receivable_batch_no": receivable["batch_no"] if receivable else None,
        "receivable_status": receivable["status"] if receivable else None,
    }


def list_miller_contracts(
    supplier_profile_id,
    *,
    miller_user_id=None,
    branch_id="",
    search="",
    contract_status="",
    product_type="",
    rice_variety="",
    year="",
    month="",
    sort_by="newest",
):
    if miller_user_id is not None and not branch_id:
        conditions = ["sp.user_id = %s"]
        params = [_normalize_id(miller_user_id, "Miller User ID")]
    elif miller_user_id is not None:
        branch_ids, _ = resolve_authorized_branch_ids(miller_user_id, branch_id)
        placeholders = ", ".join(["%s"] * len(branch_ids))
        conditions = [f"c.supplier_profile_id IN ({placeholders})"]
        params = list(branch_ids)
    else:
        branch_ids = [_normalize_id(supplier_profile_id, "Miller Profile ID")]
        placeholders = ", ".join(["%s"] * len(branch_ids))
        conditions = [f"c.supplier_profile_id IN ({placeholders})"]
        params = list(branch_ids)

    search = _normalize_text(search)
    if search:
        kw = f"%{search.lower()}%"
        conditions.append(
            """
            (
                LOWER(c.contract_code) LIKE %s
                OR LOWER(COALESCE(fprof.farm_lot_name, '')) LIKE %s
                OR LOWER(COALESCE(fu.first_name, '')) LIKE %s
                OR LOWER(COALESCE(fu.last_name, '')) LIKE %s
                OR LOWER(CONCAT_WS(' ', fu.first_name, fu.last_name)) LIKE %s
                OR LOWER(COALESCE(fp.rice_variety, '')) LIKE %s
                OR LOWER(COALESCE(fp.product_code, '')) LIKE %s
                OR LOWER(COALESCE(sp.business_name, '')) LIKE %s
            )
            """
        )
        params.extend([kw] * 8)

    status_clean = _normalize_text(contract_status).lower()
    if status_clean:
        status_map = {
            "active": "Active",
            "completed": "Completed",
            "void_requested": "Void Requested",
            "voided": "Voided",
        }
        if status_clean not in status_map:
            raise ValueError("Invalid contract status.")
        conditions.append("c.contract_status = %s")
        params.append(status_map[status_clean])

    product_type_db = _normalize_product_type_db(product_type)
    if product_type_db:
        conditions.append("fp.product_type = %s")
        params.append(product_type_db)

    rice_variety = _normalize_text(rice_variety)
    if rice_variety:
        conditions.append("LOWER(COALESCE(fp.rice_variety, '')) LIKE %s")
        params.append(f"%{rice_variety.lower()}%")

    if year:
        year_int = _normalize_id(year, "year")
        conditions.append("YEAR(c.created_at) = %s")
        params.append(year_int)

    month_int = _normalize_month(month)
    if month_int:
        conditions.append("MONTH(c.created_at) = %s")
        params.append(month_int)

    sort_key = _normalize_text(sort_by).lower() or "newest"
    order_map = {
        "oldest": "c.created_at ASC, c.contract_id ASC",
        "fulfillment": "c.fulfillment_date ASC, c.contract_id DESC",
        "newest": "c.created_at DESC, c.contract_id DESC",
    }
    order_by_sql = order_map.get(sort_key, order_map["newest"])

    query = f"""
        SELECT
            c.contract_id,
            c.farm_profile_id,
            c.supplier_profile_id,
            c.farm_product_id,
            c.contract_code,
            c.contract_source,
            c.application_id,
            c.bidding_offer_id,
            c.contracted_quantity_kg,
            c.agreed_price_per_kg,
            c.total_contract_value,
            c.contract_start_date,
            c.fulfillment_date,
            c.fulfillment_method,
            c.fulfillment_location,
            c.agreed_terms,
            c.farmer_signature,
            c.farmer_signed_at,
            c.miller_signature,
            c.miller_signed_at,
            c.contract_status,
            c.void_reason,
            c.voided_at,
            c.created_at,
            c.updated_at,
            sp.business_name,
            sp.organization_name,
            fu.user_id AS farmer_user_id,
            CONCAT_WS(
                ' ',
                NULLIF(TRIM(fu.first_name), ''),
                NULLIF(TRIM(fu.middle_initial), ''),
                NULLIF(TRIM(fu.last_name), ''),
                NULLIF(TRIM(fu.suffix), '')
            ) AS farmer_name,
            fu.email AS farmer_email,
            fu.contact_number AS farmer_contact_number,
            fu.barangay AS farm_barangay,
            fprof.farm_lot_name,
            fprof.street_address AS farm_street_address,
            fprof.municipality AS farm_municipality,
            fprof.province AS farm_province,
            fprof.postal_code AS farm_postal_code,
            fp.product_code,
            fp.product_type,
            fp.rice_variety,
            fp.product_grade,
            fp.product_description,
            fp.product_image
        FROM existing_grainrise_farmer_contracts c
        INNER JOIN supplier_profiles sp ON sp.supplier_profile_id = c.supplier_profile_id
        INNER JOIN farm_profile fprof ON fprof.farm_profile_id = c.farm_profile_id
        INNER JOIN users fu ON fu.user_id = fprof.user_id
        LEFT JOIN existing_grainrise_farmer_products fp ON fp.farm_product_id = c.farm_product_id
        WHERE {" AND ".join(conditions)}
        ORDER BY {order_by_sql}
    """

    with connection.cursor() as cursor:
        cursor.execute(query, params)
        rows = _rows_to_dicts(cursor)

    return [_format_contract_row(r) for r in rows]


def get_miller_contract_details(supplier_profile_id, contract_id, *, miller_user_id=None):
    contract_id = _normalize_id(contract_id, "Contract ID")
    if miller_user_id is not None:
        owner_clause = "sp.user_id = %s"
        owner_params = [_normalize_id(miller_user_id, "Miller User ID")]
    else:
        owner_clause = "c.supplier_profile_id = %s"
        owner_params = [_normalize_id(supplier_profile_id, "Miller Profile ID")]

    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT
                c.contract_id,
                c.farm_profile_id,
                c.supplier_profile_id,
                c.farm_product_id,
                c.contract_code,
                c.contract_source,
                c.application_id,
                c.bidding_offer_id,
                c.contracted_quantity_kg,
                c.agreed_price_per_kg,
                c.total_contract_value,
                c.contract_start_date,
                c.fulfillment_date,
                c.fulfillment_method,
                c.fulfillment_location,
                c.agreed_terms,
                c.farmer_signature,
                c.farmer_signed_at,
                c.miller_signature,
                c.miller_signed_at,
                c.contract_status,
                c.void_reason,
                c.voided_at,
                c.created_at,
                c.updated_at,
                sp.business_name,
                sp.organization_name,
                fu.user_id AS farmer_user_id,
                CONCAT_WS(
                    ' ',
                    NULLIF(TRIM(fu.first_name), ''),
                    NULLIF(TRIM(fu.middle_initial), ''),
                    NULLIF(TRIM(fu.last_name), ''),
                    NULLIF(TRIM(fu.suffix), '')
                ) AS farmer_name,
                fu.email AS farmer_email,
                fu.contact_number AS farmer_contact_number,
                fu.barangay AS farm_barangay,
                fprof.farm_lot_name,
                fprof.street_address AS farm_street_address,
                fprof.municipality AS farm_municipality,
                fprof.province AS farm_province,
                fprof.postal_code AS farm_postal_code,
                fp.product_code,
                fp.product_type,
                fp.rice_variety,
                fp.product_grade,
                fp.product_description,
                fp.product_image
            FROM existing_grainrise_farmer_contracts c
            INNER JOIN supplier_profiles sp ON sp.supplier_profile_id = c.supplier_profile_id
            INNER JOIN farm_profile fprof ON fprof.farm_profile_id = c.farm_profile_id
            INNER JOIN users fu ON fu.user_id = fprof.user_id
            LEFT JOIN existing_grainrise_farmer_products fp ON fp.farm_product_id = c.farm_product_id
            WHERE c.contract_id = %s
              AND {owner_clause}
            LIMIT 1
            """,
            [contract_id] + owner_params,
        )
        r = _row_to_dict(cursor)
        if not r:
            return None

        receivable = None
        if str(r.get("contract_status") or "").strip().lower() == "completed":
            cursor.execute(
                """
                SELECT inbound_order_id, batch_no, status
                FROM inbound_order
                WHERE supplier_profile_id = %s
                  AND farm_profile_id = %s
                  AND farmer_terms LIKE %s
                ORDER BY inbound_order_id DESC
                LIMIT 1
                """,
                [r["supplier_profile_id"], r["farm_profile_id"], f"%[Contract: {r['contract_code']}]%"],
            )
            receivable = _row_to_dict(cursor)

    return _format_contract_row(r, receivable=receivable)

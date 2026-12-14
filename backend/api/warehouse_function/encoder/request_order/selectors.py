import datetime
from zoneinfo import ZoneInfo

from django.db import connection
from django.utils import timezone

PH_TZ = ZoneInfo("Asia/Manila")

# Terminal statuses that no longer block reordering for a warehouse branch.
TERMINAL_PURCHASE_REQUEST_STATUSES = {
    "received",
    "completed",
    "declined",
    "supplier_declined",
    "miller_declined",
    "rejected",
    "cancelled",
    "canceled",
}

TERMINAL_ONLINE_ORDER_STATUSES = {
    "received",
    "completed",
    "delivered",
    "declined",
    "supplier_declined",
    "miller_declined",
    "rejected",
    "cancelled",
    "canceled",
    "add to cart",
}

DECLINED_ONLINE_ORDER_STATUSES = {
    "declined",
    "supplier_declined",
    "miller_declined",
    "rejected",
    "cancelled",
    "canceled",
}

# Qualifying online sales status for warehouse_online_customer historical demand.
QUALIFYING_WAREHOUSE_ONLINE_SALE_STATUSES = ("delivered",)


def _today_ph():
    return timezone.localtime(timezone.now(), PH_TZ).date()


def _rows_to_dicts(cursor):
    columns = [col[0] for col in cursor.description]
    return [dict(zip(columns, row)) for row in cursor.fetchall()]


def _row_to_dict(cursor):
    row = cursor.fetchone()
    if row is None:
        return None
    columns = [col[0] for col in cursor.description]
    return dict(zip(columns, row))


def normalize_product_variant_name(product_name):
    """Canonical branch-scoped variant key for duplicate and pairing checks."""
    return " ".join(str(product_name or "").strip().lower().split())


def format_readable_date(date_val):
    if not date_val:
        return None
    if isinstance(date_val, datetime.datetime):
        date_val = date_val.date()
    elif isinstance(date_val, str):
        try:
            date_val = datetime.date.fromisoformat(date_val[:10])
        except ValueError:
            return date_val
    month_names = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun",
        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ]
    return f"{month_names[date_val.month - 1]} {date_val.day}, {date_val.year}"


def _compute_supplier_display_name(
    *,
    supplier_profile_id=None,
    registered_business_name=None,
    registered_organization_name=None,
    external_business_name=None,
    external_contact_person=None,
):
    if supplier_profile_id is not None:
        b_name = str(registered_business_name or "").strip()
        if b_name:
            return b_name
        org_name = str(registered_organization_name or "").strip()
        if org_name:
            return org_name
        return f"GRAINRISE Miller #{supplier_profile_id}"

    ext_name = str(external_business_name or "").strip()
    if ext_name:
        return ext_name
    ext_contact = str(external_contact_person or "").strip()
    if ext_contact:
        return ext_contact
    return "Non-GRAINRISE Supplier"


def build_supplier_key(supplier_profile_id=None, external_contact_id=None):
    if supplier_profile_id is not None:
        return f"miller:{int(supplier_profile_id)}"
    if external_contact_id is not None:
        return f"external:{int(external_contact_id)}"
    return ""


def parse_supplier_key(supplier_key=None, supplier_profile_id=None, external_contact_id=None):
    """
    Parse and validate mutually exclusive supplier identifiers into
    `(supplier_profile_id, warehouse_nongrainrise_supplier_contact_id, supplier_source, supplier_key)`.
    """
    parsed_miller_id = None
    parsed_external_id = None

    if supplier_key is not None and str(supplier_key).strip() != "":
        raw_key = str(supplier_key).strip()
        if raw_key.startswith("miller:"):
            try:
                parsed_miller_id = int(raw_key.split(":", 1)[1])
            except (TypeError, ValueError):
                raise ValueError("Invalid registered Miller supplier key.")
        elif raw_key.startswith("external:"):
            try:
                parsed_external_id = int(raw_key.split(":", 1)[1])
            except (TypeError, ValueError):
                raise ValueError("Invalid Non-GRAINRISE supplier key.")
        else:
            raise ValueError("Invalid supplier_key format. Expected 'miller:<id>' or 'external:<id>'.")

    if supplier_profile_id is not None and str(supplier_profile_id).strip() != "":
        try:
            sp_id = int(supplier_profile_id)
        except (TypeError, ValueError):
            raise ValueError("Invalid supplier_profile_id.")
        if parsed_miller_id is not None and parsed_miller_id != sp_id:
            raise ValueError("Conflicting registered Miller supplier identifiers.")
        parsed_miller_id = sp_id

    if external_contact_id is not None and str(external_contact_id).strip() != "":
        try:
            ext_id = int(external_contact_id)
        except (TypeError, ValueError):
            raise ValueError("Invalid warehouse_nongrainrise_supplier_contact_id.")
        if parsed_external_id is not None and parsed_external_id != ext_id:
            raise ValueError("Conflicting Non-GRAINRISE supplier identifiers.")
        parsed_external_id = ext_id

    if parsed_miller_id is not None and parsed_external_id is not None:
        raise ValueError("Exactly one supplier source must be selected.")
    if parsed_miller_id is None and parsed_external_id is None:
        raise ValueError("Supplier selection is required.")

    if parsed_miller_id is not None:
        if parsed_miller_id <= 0:
            raise ValueError("Invalid supplier_profile_id.")
        return parsed_miller_id, None, "grainrise", f"miller:{parsed_miller_id}"

    if parsed_external_id <= 0:
        raise ValueError("Invalid warehouse_nongrainrise_supplier_contact_id.")
    return None, parsed_external_id, "non_grainrise", f"external:{parsed_external_id}"


def get_warehouse_branch_info(warehouse_profile_id):
    """Retrieve authenticated warehouse branch metadata and geographic location."""
    sql = """
        SELECT
            wp.warehouse_profile_id,
            wp.user_id,
            wp.business_name,
            wp.organization_name,
            wp.province,
            wp.municipality,
            wp.postal_code,
            wp.barangay,
            wp.street_address,
            wp.official_email,
            wp.official_contact_number
        FROM warehouse_profiles wp
        WHERE wp.warehouse_profile_id = %s
        LIMIT 1
    """
    with connection.cursor() as cursor:
        cursor.execute(sql, [warehouse_profile_id])
        return _row_to_dict(cursor)


def get_ongoing_branch_request_variants(warehouse_profile_id):
    """
    Return a dict mapping normalized product_name -> active request summary
    for ALL ongoing requests belonging to `warehouse_profile_id` regardless of
    supplier, inventory batch, or requesting Encoder.

    Checks both:
    1. `warehouse_purchase_requests` (active / non-terminal status, accounting for
       declined/cancelled linked `miller_online_customer` rows).
    2. Unlinked ongoing `miller_online_customer` orders where
       `warehouse_buyer_id = warehouse_profile_id`.
    """
    ongoing = {}

    sql_pr = """
        SELECT
            wpr.purchase_request_id,
            wpr.batch_no,
            wpr.product_name,
            wpr.status,
            wpr.created_at,
            moc.status AS linked_online_status
        FROM warehouse_purchase_requests wpr
        LEFT JOIN miller_online_customer moc
            ON moc.online_order_id = wpr.miller_online_order_id
           AND moc.warehouse_buyer_id = wpr.warehouse_profile_id
        WHERE wpr.warehouse_profile_id = %s
        ORDER BY wpr.purchase_request_id DESC
    """
    with connection.cursor() as cursor:
        cursor.execute(sql_pr, [warehouse_profile_id])
        for row in _rows_to_dicts(cursor):
            pr_status = str(row.get("status") or "").strip().lower()
            linked_status = str(row.get("linked_online_status") or "").strip().lower()

            if pr_status in TERMINAL_PURCHASE_REQUEST_STATUSES:
                continue
            if linked_status in DECLINED_ONLINE_ORDER_STATUSES:
                continue

            norm_name = normalize_product_variant_name(row.get("product_name"))
            if not norm_name or norm_name in ongoing:
                continue
            ongoing[norm_name] = {
                "source": "warehouse_purchase_requests",
                "purchase_request_id": row.get("purchase_request_id"),
                "batch_no": row.get("batch_no"),
                "product_name": str(row.get("product_name") or "").strip(),
                "status": row.get("status"),
            }

    sql_unlinked_moc = """
        SELECT
            moc.online_order_id,
            moc.batch_no,
            moc.status,
            mp.product_name
        FROM miller_online_customer moc
        INNER JOIN miller_products mp
            ON mp.product_id = moc.miller_product_id
        WHERE moc.warehouse_buyer_id = %s
          AND NOT EXISTS (
              SELECT 1
              FROM warehouse_purchase_requests wpr_link
              WHERE wpr_link.warehouse_profile_id = moc.warehouse_buyer_id
                AND wpr_link.miller_online_order_id = moc.online_order_id
          )
        ORDER BY moc.online_order_id DESC
    """
    with connection.cursor() as cursor:
        cursor.execute(sql_unlinked_moc, [warehouse_profile_id])
        for row in _rows_to_dicts(cursor):
            moc_status = str(row.get("status") or "").strip().lower()
            if moc_status in TERMINAL_ONLINE_ORDER_STATUSES:
                continue
            norm_name = normalize_product_variant_name(row.get("product_name"))
            if not norm_name or norm_name in ongoing:
                continue
            ongoing[norm_name] = {
                "source": "miller_online_customer",
                "online_order_id": row.get("online_order_id"),
                "batch_no": row.get("batch_no"),
                "product_name": str(row.get("product_name") or "").strip(),
                "status": row.get("status"),
            }

    return ongoing


def _evaluate_warehouse_product_row(row, today):
    """Evaluate stock condition, expiry status, and eligibility on a warehouse_products row."""
    status = str(row.get("status") or "").strip().lower()
    stock_qty = float(row.get("stock_quantity") or 0.0)

    exp_date = row.get("expiry_date")
    if isinstance(exp_date, datetime.datetime):
        exp_date = exp_date.date()
    elif isinstance(exp_date, str) and exp_date.strip():
        try:
            exp_date = datetime.date.fromisoformat(exp_date.strip()[:10])
        except ValueError:
            exp_date = None

    days_to_expiry = (exp_date - today).days if exp_date is not None else None
    is_expired = days_to_expiry is not None and days_to_expiry < 0
    is_near_expiry = days_to_expiry is not None and 0 <= days_to_expiry <= 45
    is_incoming_expiry = days_to_expiry is not None and 46 <= days_to_expiry <= 90

    is_no_stock = stock_qty <= 0
    is_low_stock = 0 < stock_qty < 200

    # Unmilled products are never eligible for Warehouse procurement.
    if status == "unmilled":
        return None

    if status == "active":
        is_healthy = (stock_qty >= 200) and (not is_expired) and (not is_near_expiry)
        if is_no_stock:
            stock_condition = "Out of Stock"
        elif is_low_stock:
            stock_condition = "Low Stock"
        else:
            stock_condition = "In Stock"
    elif status == "archived":
        is_healthy = False
        if is_no_stock:
            stock_condition = "Out of Stock"
        elif is_low_stock:
            stock_condition = "Low Stock"
        else:
            stock_condition = "Archived"
    else:
        return None

    if is_expired:
        expiry_status = "Expired"
    elif is_near_expiry:
        expiry_status = "Near Expiry"
    elif is_incoming_expiry:
        expiry_status = "Incoming"
    else:
        expiry_status = None

    # Priority order matching Miller Encoder:
    # Active before Archived; Expired > Out of Stock > Near Expiry > Low Stock > Archived.
    if status == "active":
        if is_expired:
            eligibility_reason = "Expired"
            priority_rank = (0, 0, int(row["product_id"]))
        elif is_no_stock:
            eligibility_reason = "Out of Stock"
            priority_rank = (0, 1, int(row["product_id"]))
        elif is_near_expiry:
            eligibility_reason = "Near Expiry"
            priority_rank = (0, 2, int(row["product_id"]))
        elif is_low_stock:
            eligibility_reason = "Low Stock"
            priority_rank = (0, 3, int(row["product_id"]))
        else:
            eligibility_reason = None
            priority_rank = (0, 99, int(row["product_id"]))
    else:
        if is_expired:
            eligibility_reason = "Archived · Expired"
            priority_rank = (1, 0, int(row["product_id"]))
        elif is_no_stock:
            eligibility_reason = "Archived · Out of Stock"
            priority_rank = (1, 1, int(row["product_id"]))
        elif is_near_expiry:
            eligibility_reason = "Archived · Near Expiry"
            priority_rank = (1, 2, int(row["product_id"]))
        elif is_low_stock:
            eligibility_reason = "Archived · Low Stock"
            priority_rank = (1, 3, int(row["product_id"]))
        else:
            eligibility_reason = "Archived"
            priority_rank = (1, 4, int(row["product_id"]))

    supplier_profile_id = row.get("supplier_profile_id")
    external_contact_id = row.get("warehouse_nongrainrise_supplier_contact_id")
    is_grainrise = supplier_profile_id is not None

    supplier_display = _compute_supplier_display_name(
        supplier_profile_id=supplier_profile_id,
        registered_business_name=row.get("registered_business_name"),
        registered_organization_name=row.get("registered_organization_name"),
        external_business_name=row.get("external_business_name"),
        external_contact_person=row.get("external_contact_person"),
    )

    return {
        "product_id": int(row["product_id"]),
        "warehouse_profile_id": int(row["warehouse_profile_id"]),
        "product_code": row.get("product_code") or "",
        "product_name": str(row.get("product_name") or "").strip(),
        "normalized_product_name": normalize_product_variant_name(row.get("product_name")),
        "product_description": row.get("product_description") or "",
        "product_image": row.get("product_image") or None,
        "stock_quantity": round(stock_qty, 2),
        "unit_cost": round(float(row["unit_cost"]), 2) if row.get("unit_cost") is not None else None,
        "shelf_location": row.get("shelf_location") or "",
        "status": status,
        "expiry_date": exp_date.isoformat() if exp_date else None,
        "expiry_date_display": format_readable_date(exp_date) if exp_date else None,
        "days_to_expiry": days_to_expiry,
        "expiry_status": expiry_status,
        "stock_condition": stock_condition,
        "eligibility_reason": eligibility_reason,
        "is_healthy": is_healthy,
        "is_eligible": (not is_healthy) and (eligibility_reason is not None),
        "priority_rank": priority_rank,
        "supplier_profile_id": int(supplier_profile_id) if supplier_profile_id is not None else None,
        "warehouse_nongrainrise_supplier_contact_id": (
            int(external_contact_id) if external_contact_id is not None else None
        ),
        "supplier_source": "grainrise" if is_grainrise else "non_grainrise",
        "supplier_source_label": "GRAINRISE Miller" if is_grainrise else "Non-GRAINRISE",
        "supplier_key": build_supplier_key(supplier_profile_id, external_contact_id),
        "supplier_display_name": supplier_display,
        "supplier_is_eligible": bool(row.get("supplier_is_eligible")),
    }


def _fetch_branch_warehouse_products_with_suppliers(warehouse_profile_id):
    """
    Fetch all active/archived warehouse_products for `warehouse_profile_id` with
    supplier eligibility flags for both registered GRAINRISE Millers and
    branch-owned Non-GRAINRISE contacts.
    """
    sql = """
        SELECT
            wp.product_id,
            wp.warehouse_profile_id,
            wp.supplier_profile_id,
            wp.warehouse_nongrainrise_supplier_contact_id,
            wp.product_code,
            wp.product_name,
            wp.product_description,
            wp.product_image,
            wp.expiry_date,
            wp.stock_quantity,
            wp.unit_cost,
            wp.shelf_location,
            wp.status,
            sp.business_name AS registered_business_name,
            sp.organization_name AS registered_organization_name,
            ngsc.business_name AS external_business_name,
            ngsc.contact_person AS external_contact_person,
            CASE
                WHEN wp.supplier_profile_id IS NOT NULL THEN (
                    sp.supplier_profile_id IS NOT NULL
                    AND u.user_id IS NOT NULL
                    AND LOWER(TRIM(COALESCE(u.status, ''))) = 'active'
                    AND LOWER(TRIM(COALESCE(u.user_role, ''))) IN ('miller', 'miller_manager')
                )
                WHEN wp.warehouse_nongrainrise_supplier_contact_id IS NOT NULL THEN (
                    ngsc.warehouse_nongrainrise_supplier_contact_id IS NOT NULL
                    AND LOWER(TRIM(COALESCE(ngsc.status, ''))) = 'active'
                )
                ELSE 0
            END AS supplier_is_eligible
        FROM warehouse_products wp
        LEFT JOIN supplier_profiles sp
            ON sp.supplier_profile_id = wp.supplier_profile_id
        LEFT JOIN users u
            ON u.user_id = sp.user_id
        LEFT JOIN warehouse_nongrainrise_supplier_contacts ngsc
            ON ngsc.warehouse_nongrainrise_supplier_contact_id = wp.warehouse_nongrainrise_supplier_contact_id
           AND ngsc.warehouse_profile_id = wp.warehouse_profile_id
        WHERE wp.warehouse_profile_id = %s
          AND LOWER(TRIM(wp.status)) IN ('active', 'archived')
        ORDER BY wp.product_id ASC
    """
    with connection.cursor() as cursor:
        cursor.execute(sql, [warehouse_profile_id])
        return _rows_to_dicts(cursor)


def resolve_registered_miller_product_match(supplier_profile_id, product_name, *, for_update=False):
    """
    Resolve active `miller_products` match for a registered GRAINRISE Miller.

    Rules:
    - Never arbitrarily pick an upstream batch when multiple active matches exist.
    - Return `miller_product_id` ONLY when exactly one valid active non-expired
      match with positive stock exists (`resolution_status = 'unambiguous'`).
    - When multiple active non-expired matches with positive stock exist, return
      `miller_product_id = None` and `resolution_status = 'multiple_matches'` with
      combined available stock and an explicit allocation dependency note.
    - When matching variant rows exist for the Miller but all have 0 stock or are
      expired, return `resolution_status = 'out_of_stock'` so availability
      validation blocks over-ordering.
    - When the Miller has no exact product_name listing in `miller_products`,
      return `resolution_status = 'no_exact_catalog_match'` (with `miller_product_id = None`)
      and report the unresolved allocation dependency transparently.
    """
    today = _today_ph()
    norm_name = normalize_product_variant_name(product_name)
    if not supplier_profile_id or not norm_name:
        return {
            "resolution_status": "not_applicable",
            "miller_product_id": None,
            "available_stock_kg": None,
            "match_count": 0,
            "has_catalog_listing": False,
            "allocation_note": None,
        }

    lock_clause = " FOR UPDATE" if for_update else ""
    sql = f"""
        SELECT
            mp.product_id,
            mp.product_code,
            mp.product_name,
            mp.stock_quantity,
            mp.unit_cost,
            mp.expiry_date,
            mp.status
        FROM miller_products mp
        WHERE mp.supplier_profile_id = %s
          AND LOWER(TRIM(mp.status)) = 'active'
          AND LOWER(TRIM(mp.product_name)) = %s
        ORDER BY mp.product_id ASC{lock_clause}
    """
    with connection.cursor() as cursor:
        cursor.execute(sql, [int(supplier_profile_id), norm_name])
        rows = _rows_to_dicts(cursor)

    if not rows:
        return {
            "resolution_status": "no_exact_catalog_match",
            "miller_product_id": None,
            "available_stock_kg": None,
            "match_count": 0,
            "has_catalog_listing": False,
            "allocation_note": (
                "No exact active Miller inventory listing matches this variant name; "
                "upstream batch allocation will be verified during manager approval."
            ),
        }

    available_rows = []
    for r in rows:
        qty = float(r.get("stock_quantity") or 0.0)
        exp = r.get("expiry_date")
        if isinstance(exp, datetime.datetime):
            exp = exp.date()
        is_expired = exp is not None and exp < today
        if qty > 0 and not is_expired:
            available_rows.append(
                {
                    "product_id": int(r["product_id"]),
                    "product_code": r.get("product_code") or "",
                    "stock_quantity": round(qty, 2),
                    "expiry_date": exp.isoformat() if exp else None,
                }
            )

    if len(available_rows) == 0:
        return {
            "resolution_status": "out_of_stock",
            "miller_product_id": None,
            "available_stock_kg": 0.0,
            "match_count": 0,
            "has_catalog_listing": True,
            "allocation_note": (
                "The selected registered GRAINRISE Miller carries this variant but currently "
                "has no available non-expired active stock."
            ),
        }

    if len(available_rows) == 1:
        matched = available_rows[0]
        return {
            "resolution_status": "unambiguous",
            "miller_product_id": matched["product_id"],
            "available_stock_kg": matched["stock_quantity"],
            "match_count": 1,
            "has_catalog_listing": True,
            "allocation_note": None,
        }

    total_available = round(sum(r["stock_quantity"] for r in available_rows), 2)
    return {
        "resolution_status": "multiple_matches",
        "miller_product_id": None,
        "available_stock_kg": total_available,
        "match_count": len(available_rows),
        "has_catalog_listing": True,
        "allocation_note": (
            f"Multiple active Miller batches ({len(available_rows)} batches totaling "
            f"{total_available:,.2f} kg) match this variant; upstream batch allocation "
            f"remains unassigned until approval/fulfillment."
        ),
    }


def list_eligible_warehouse_request_products(warehouse_profile_id):
    """
    Return eligible Warehouse inventory products for the Request Orders dropdowns.

    Rules enforced:
    1. Strictly scoped to `warehouse_profile_id`.
    2. Excludes `unmilled` rows.
    3. Groups by `(normalized_product_name, supplier_key)`:
       - If ANY active row in that pair is healthy (`stock_quantity >= 200` and
         not expired and not near expiry), the entire pair is EXCLUDED.
       - Supplier must be active/eligible (`supplier_profiles` + active miller user,
         or active branch-owned `warehouse_nongrainrise_supplier_contacts`).
    4. Branch-scoped duplicate request exclusion:
       - If ANY ongoing purchase request / unlinked Miller online order exists in
         this branch for `normalized_product_name` (regardless of supplier or batch),
         ALL pairs for that `normalized_product_name` are EXCLUDED from the dropdown.
    5. Selects one deterministic winner row per eligible pair, and attaches
       `matching_product_ids` for historical sales aggregation and registered Miller
       availability metadata.
    """
    today = _today_ph()
    raw_rows = _fetch_branch_warehouse_products_with_suppliers(warehouse_profile_id)
    ongoing_variants = get_ongoing_branch_request_variants(warehouse_profile_id)

    grouped_pairs = {}
    for raw in raw_rows:
        evaluated = _evaluate_warehouse_product_row(raw, today)
        if not evaluated:
            continue
        if not evaluated["supplier_key"]:
            continue
        pair_key = (evaluated["normalized_product_name"], evaluated["supplier_key"])
        grouped_pairs.setdefault(pair_key, []).append(evaluated)

    eligible_results = []
    for (norm_name, _supplier_key), items in grouped_pairs.items():
        if not norm_name:
            continue

        # Branch-scoped duplicate exclusion across all suppliers/batches.
        if norm_name in ongoing_variants:
            continue

        # Pair-level healthy inventory exclusion.
        if any(item["is_healthy"] for item in items):
            continue

        # Supplier must be active and eligible.
        if not any(item["supplier_is_eligible"] for item in items):
            continue

        candidates = [item for item in items if item["is_eligible"] and item["supplier_is_eligible"]]
        if not candidates:
            continue

        candidates.sort(key=lambda item: item["priority_rank"])
        winner = dict(candidates[0])
        winner.pop("priority_rank", None)
        winner.pop("supplier_is_eligible", None)
        winner["matching_product_ids"] = sorted({item["product_id"] for item in items})

        if winner["supplier_source"] == "grainrise" and winner["supplier_profile_id"] is not None:
            miller_match = resolve_registered_miller_product_match(
                winner["supplier_profile_id"],
                winner["product_name"],
            )
            winner["miller_match"] = miller_match
        else:
            winner["miller_match"] = {
                "resolution_status": "not_applicable",
                "miller_product_id": None,
                "available_stock_kg": None,
                "match_count": 0,
                "has_catalog_listing": False,
                "allocation_note": None,
            }

        eligible_results.append(winner)

    eligible_results.sort(
        key=lambda item: (
            item["product_name"].lower(),
            item["supplier_display_name"].lower(),
            item["product_id"],
        )
    )
    return eligible_results


def get_warehouse_product_for_request(
    warehouse_profile_id,
    product_id,
    *,
    supplier_profile_id=None,
    external_contact_id=None,
    supplier_key=None,
):
    """
    Validate and retrieve a specific eligible warehouse product + supplier pair
    for forecasting or submission.

    Explicitly checks:
    - Branch ownership
    - Active/archived status (never unmilled)
    - Supplier ownership & active status matching the product row
    - Branch-scoped ongoing duplicate request rule (raises clear ValueError if blocked)
    - Pair-level healthy inventory exclusion (raises clear ValueError if healthy exists)
    """
    sp_id, ext_id, _source, resolved_supplier_key = parse_supplier_key(
        supplier_key=supplier_key,
        supplier_profile_id=supplier_profile_id,
        external_contact_id=external_contact_id,
    )

    today = _today_ph()
    raw_rows = _fetch_branch_warehouse_products_with_suppliers(warehouse_profile_id)

    target_eval = None
    for raw in raw_rows:
        if int(raw["product_id"]) == int(product_id):
            target_eval = _evaluate_warehouse_product_row(raw, today)
            break

    if target_eval is None:
        raise ValueError("Selected warehouse product was not found in your branch or is not eligible.")

    if target_eval["supplier_key"] != resolved_supplier_key:
        raise ValueError("Selected supplier does not match the selected warehouse inventory product.")

    if not target_eval["supplier_is_eligible"]:
        raise ValueError("The selected supplier is inactive or not authorized for this warehouse branch.")

    norm_name = target_eval["normalized_product_name"]

    # Branch-scoped duplicate request validation across ALL suppliers and batches.
    ongoing_variants = get_ongoing_branch_request_variants(warehouse_profile_id)
    if norm_name in ongoing_variants:
        existing = ongoing_variants[norm_name]
        existing_ref = existing.get("batch_no") or (
            f"PR-{existing['purchase_request_id']}"
            if existing.get("purchase_request_id")
            else f"PO-{existing.get('online_order_id')}"
        )
        raise ValueError(
            f"An ongoing purchase request ({existing_ref}) already exists for "
            f"'{target_eval['product_name']}' in this warehouse branch. "
            f"Only one ongoing request per product variant is allowed per branch."
        )

    # Check all rows in the same (norm_name, supplier_key) pair for healthy exclusion
    # and collect all product IDs for historical sales aggregation.
    pair_items = []
    for raw in raw_rows:
        ev = _evaluate_warehouse_product_row(raw, today)
        if not ev:
            continue
        if (
            ev["normalized_product_name"] == norm_name
            and ev["supplier_key"] == resolved_supplier_key
        ):
            pair_items.append(ev)

    if any(item["is_healthy"] for item in pair_items):
        raise ValueError(
            f"'{target_eval['product_name']}' from {target_eval['supplier_display_name']} "
            f"currently has healthy active inventory (>= 200 kg and not near expiry) "
            f"and is not eligible for reordering."
        )

    if not target_eval["is_eligible"]:
        raise ValueError(
            f"'{target_eval['product_name']}' does not meet reordering eligibility criteria."
        )

    result = dict(target_eval)
    result.pop("priority_rank", None)
    result.pop("supplier_is_eligible", None)
    result["matching_product_ids"] = sorted({item["product_id"] for item in pair_items})
    result["supplier_profile_id"] = sp_id
    result["warehouse_nongrainrise_supplier_contact_id"] = ext_id
    return result


def get_warehouse_historical_product_demand(warehouse_profile_id, product_ids):
    """
    Aggregate last 12 months of actual Warehouse sales for the given `product_ids`
    from BOTH:
    - `warehouse_ftf_sales` (`quantity_sold`)
    - `warehouse_online_customer` (`ordered_quantity` where `LOWER(TRIM(status)) = 'delivered'`)

    Returns chronological list of active months (excluding zero-sales months),
    matching Miller Encoder's Historical Demand bar chart schema.
    """
    clean_ids = sorted({int(pid) for pid in (product_ids or []) if pid is not None})
    if not clean_ids:
        return []

    today = _today_ph()
    # Start of month 11 months ago (covers 12-month inclusive window up to current month).
    start_year = today.year
    start_month = today.month - 11
    while start_month <= 0:
        start_month += 12
        start_year -= 1
    window_start = datetime.datetime(start_year, start_month, 1, 0, 0, 0, tzinfo=PH_TZ)
    window_start_str = window_start.strftime("%Y-%m-%d %H:%M:%S")

    placeholders = ", ".join(["%s"] * len(clean_ids))
    month_totals = {}

    sql_ftf = f"""
        SELECT
            YEAR(created_at) AS yr,
            MONTH(created_at) AS mo,
            COALESCE(SUM(quantity_sold), 0) AS total_qty
        FROM warehouse_ftf_sales
        WHERE warehouse_profile_id = %s
          AND warehouse_product_id IN ({placeholders})
          AND created_at >= %s
        GROUP BY YEAR(created_at), MONTH(created_at)
    """

    sql_online = f"""
        SELECT
            YEAR(created_at) AS yr,
            MONTH(created_at) AS mo,
            COALESCE(SUM(ordered_quantity), 0) AS total_qty
        FROM warehouse_online_customer
        WHERE warehouse_profile_id = %s
          AND warehouse_product_id IN ({placeholders})
          AND LOWER(TRIM(status)) IN ('delivered')
          AND created_at >= %s
        GROUP BY YEAR(created_at), MONTH(created_at)
    """

    params = [int(warehouse_profile_id), *clean_ids, window_start_str]
    with connection.cursor() as cursor:
        cursor.execute(sql_ftf, params)
        for row in _rows_to_dicts(cursor):
            if row.get("yr") and row.get("mo"):
                key = (int(row["yr"]), int(row["mo"]))
                month_totals[key] = month_totals.get(key, 0.0) + float(row.get("total_qty") or 0.0)

        cursor.execute(sql_online, params)
        for row in _rows_to_dicts(cursor):
            if row.get("yr") and row.get("mo"):
                key = (int(row["yr"]), int(row["mo"]))
                month_totals[key] = month_totals.get(key, 0.0) + float(row.get("total_qty") or 0.0)

    month_short = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun",
        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ]
    month_full = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December",
    ]

    result = []
    for (yr, mo) in sorted(month_totals.keys()):
        total_sold = round(month_totals[(yr, mo)], 2)
        if total_sold <= 0:
            continue
        result.append(
            {
                "year": yr,
                "month_number": mo,
                "month_key": f"{yr:04d}-{mo:02d}",
                "short_label": month_short[mo - 1],
                "month": f"{month_full[mo - 1]} {yr}",
                "total_sold": total_sold,
            }
        )

    return result


def get_warehouse_current_month_sales(warehouse_profile_id, product_ids):
    """
    Compute actual Warehouse sales so far during the current PH calendar month
    across `warehouse_ftf_sales` and delivered `warehouse_online_customer` rows.
    """
    today = _today_ph()
    month_full = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December",
    ]
    month_label = f"{month_full[today.month - 1]} {today.year}"

    clean_ids = sorted({int(pid) for pid in (product_ids or []) if pid is not None})
    if not clean_ids:
        return {
            "month": month_label,
            "year": today.year,
            "month_number": today.month,
            "ftf_sales": 0.0,
            "online_sales": 0.0,
            "total_actual_sales": 0.0,
        }

    month_start = f"{today.year:04d}-{today.month:02d}-01 00:00:00"
    placeholders = ", ".join(["%s"] * len(clean_ids))
    params = [int(warehouse_profile_id), *clean_ids, month_start]

    sql_ftf = f"""
        SELECT COALESCE(SUM(quantity_sold), 0) AS total_qty
        FROM warehouse_ftf_sales
        WHERE warehouse_profile_id = %s
          AND warehouse_product_id IN ({placeholders})
          AND created_at >= %s
    """

    sql_online = f"""
        SELECT COALESCE(SUM(ordered_quantity), 0) AS total_qty
        FROM warehouse_online_customer
        WHERE warehouse_profile_id = %s
          AND warehouse_product_id IN ({placeholders})
          AND LOWER(TRIM(status)) IN ('delivered')
          AND created_at >= %s
    """

    ftf_total = 0.0
    online_total = 0.0
    with connection.cursor() as cursor:
        cursor.execute(sql_ftf, params)
        r1 = _row_to_dict(cursor)
        ftf_total = round(float(r1.get("total_qty") or 0.0), 2) if r1 else 0.0

        cursor.execute(sql_online, params)
        r2 = _row_to_dict(cursor)
        online_total = round(float(r2.get("total_qty") or 0.0), 2) if r2 else 0.0

    return {
        "month": month_label,
        "year": today.year,
        "month_number": today.month,
        "ftf_sales": ftf_total,
        "online_sales": online_total,
        "total_actual_sales": round(ftf_total + online_total, 2),
    }

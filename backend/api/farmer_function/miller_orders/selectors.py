import datetime
from django.db import connection


def _rows_to_dicts(cursor):
    """Convert cursor results to a list of dicts."""
    columns = [column[0] for column in cursor.description]
    return [dict(zip(columns, row)) for row in cursor.fetchall()]


def _row_to_dict(cursor):
    """Convert a single cursor result to a dict."""
    row = cursor.fetchone()
    if row is None:
        return None
    columns = [column[0] for column in cursor.description]
    return dict(zip(columns, row))


def format_readable_date(d):
    """
    Format date/datetime as: Abbreviated month, numeric day, four-digit year.
    Examples: Oct 8, 2026; Jan 5, 2027; May 2, 2026.
    """
    if not d:
        return "N/A"

    if isinstance(d, datetime.datetime):
        d = d.date()
    elif isinstance(d, str):
        try:
            clean_date_str = d.split("T")[0].split(" ")[0].strip()
            d = datetime.date.fromisoformat(clean_date_str)
        except Exception:
            return str(d)

    month_names = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun",
        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
    ]
    return f"{month_names[d.month - 1]} {d.day}, {d.year}"


def format_readable_qty(qty):
    """
    Format quantity with 'kg' suffix.
    E.g. 2300 -> '2,300 kg', 2300.5 -> '2,300.5 kg'
    """
    if qty is None:
        return "0 kg"
    try:
        val = float(qty)
        if val % 1 == 0:
            return f"{int(val):,} kg"
        return f"{val:,.2f} kg"
    except (ValueError, TypeError):
        return f"{qty} kg"


def format_complete_address(street, barangay, municipality, province, postal_code):
    """Concatenate address parts into a clean complete address string."""
    parts = []
    if street and str(street).strip():
        parts.append(str(street).strip())
    if barangay and str(barangay).strip():
        parts.append(str(barangay).strip())
    if municipality and str(municipality).strip():
        parts.append(str(municipality).strip())
    if province and str(province).strip():
        parts.append(str(province).strip())
    if postal_code and str(postal_code).strip():
        parts.append(str(postal_code).strip())
    return ", ".join(parts) if parts else "Address Not Available"


def format_owner_name(first_name, middle_initial, last_name, suffix):
    """Format user full name."""
    parts = []
    if first_name and str(first_name).strip():
        parts.append(str(first_name).strip())
    if middle_initial and str(middle_initial).strip():
        mi = str(middle_initial).strip().rstrip(".") + "."
        parts.append(mi)
    if last_name and str(last_name).strip():
        parts.append(str(last_name).strip())
    if suffix and str(suffix).strip():
        parts.append(str(suffix).strip())
    return " ".join(parts) if parts else "Miller Owner"


def _resolve_photo_url(photo_path):
    """Resolve photo path to a standard media path or absolute URL."""
    if not photo_path:
        return None
    trimmed = str(photo_path).strip()
    if not trimmed:
        return None

    if (
        trimmed.startswith("http://")
        or trimmed.startswith("https://")
        or trimmed.startswith("//")
        or trimmed.startswith("data:")
    ):
        return trimmed

    clean_path = trimmed.lstrip("/")
    while clean_path.startswith("media/"):
        clean_path = clean_path[6:]
    return f"/media/{clean_path}"


def list_farmer_miller_orders(
    farmer_user_id,
    farm_profile_id=None,
    search=None,
    start_date=None,
    end_date=None,
    sort="newest",
    page=1,
    page_size=10,
    scope="active",
):
    """
    Retrieve inbound orders assigned to the logged-in Farmer across their owned farms.
    Scopes:
      - 'active' (default): status = 'ordered' (Miller Manager-approved pending requests)
      - 'history': status IN ('farmer_confirmed', 'farmer_declined') (historical responses)
    Strictly excludes ghost/non-GRAINRISE Farmer suppliers (farm_profile_id IS NOT NULL).
    """
    if not farmer_user_id:
        return {"orders": [], "pagination": {"page": 1, "limit": page_size, "total": 0, "total_pages": 1}}

    where_clauses = [
        "fprof.user_id = %s",
    ]
    params = [farmer_user_id]

    scope_clean = str(scope or "active").strip().lower()
    if scope_clean == "history":
        where_clauses.append("LOWER(TRIM(io.status)) IN ('farmer_confirmed', 'farmer_declined')")
    elif scope_clean in ("farmer_confirmed", "farmer_declined", "ordered"):
        where_clauses.append("LOWER(TRIM(io.status)) = %s")
        params.append(scope_clean)
    else:  # default 'active'
        where_clauses.append("LOWER(TRIM(io.status)) = 'ordered'")

    if farm_profile_id:
        where_clauses.append("io.farm_profile_id = %s")
        params.append(farm_profile_id)

    # Search filter: product name, batch no, miller branch name, address
    if search and str(search).strip():
        search_pattern = f"%{str(search).strip().lower()}%"
        where_clauses.append(
            """(
                LOWER(io.product_name) LIKE %s OR
                LOWER(io.batch_no) LIKE %s OR
                LOWER(COALESCE(sp.business_name, '')) LIKE %s OR
                LOWER(COALESCE(sp.organization_name, '')) LIKE %s OR
                LOWER(COALESCE(sp.street_address, '')) LIKE %s OR
                LOWER(COALESCE(sp.municipality, '')) LIKE %s OR
                LOWER(COALESCE(sp.province, '')) LIKE %s
            )"""
        )
        params.extend([search_pattern] * 7)

    # Date Range filter: created_at
    if start_date and str(start_date).strip():
        where_clauses.append("DATE(io.created_at) >= %s")
        params.append(str(start_date).strip())

    if end_date and str(end_date).strip():
        where_clauses.append("DATE(io.created_at) <= %s")
        params.append(str(end_date).strip())

    where_sql = " AND ".join(where_clauses)

    # Sort mapping
    sort_key = str(sort or "newest").strip().lower()
    if sort_key == "oldest":
        order_by_sql = "io.created_at ASC, io.inbound_order_id ASC"
    elif sort_key == "highest_qty":
        order_by_sql = "io.ordered_quantity DESC, io.created_at DESC"
    elif sort_key == "lowest_qty":
        order_by_sql = "io.ordered_quantity ASC, io.created_at ASC"
    else:  # newest (default)
        order_by_sql = "io.created_at DESC, io.inbound_order_id DESC"

    # Count total
    count_sql = f"""
        SELECT COUNT(io.inbound_order_id)
        FROM inbound_order io
        JOIN farm_profile fprof ON fprof.farm_profile_id = io.farm_profile_id
        LEFT JOIN supplier_profiles sp ON sp.supplier_profile_id = io.supplier_profile_id
        LEFT JOIN users mu ON mu.user_id = sp.user_id
        WHERE {where_sql}
    """

    with connection.cursor() as cursor:
        cursor.execute(count_sql, params)
        total_count = cursor.fetchone()[0] or 0

    # Pagination calculation
    try:
        page = max(1, int(page))
    except (TypeError, ValueError):
        page = 1

    try:
        page_size = max(1, min(100, int(page_size)))
    except (TypeError, ValueError):
        page_size = 10

    total_pages = max(1, (total_count + page_size - 1) // page_size)
    if page > total_pages and total_count > 0:
        page = total_pages
    offset = (page - 1) * page_size

    # Data query
    data_sql = f"""
        SELECT
            io.inbound_order_id,
            io.batch_no,
            io.product_name,
            io.product_description,
            io.product_photo,
            io.ordered_quantity,
            io.expected_arrival_date,
            io.farmer_selling_price_per_kg,
            io.farmer_terms,
            io.status,
            io.created_at,
            io.farm_profile_id,
            io.farm_product_id,
            sp.supplier_profile_id,
            sp.business_name AS miller_branch_name,
            sp.street_address AS miller_street_address,
            sp.barangay AS miller_barangay,
            sp.municipality AS miller_municipality,
            sp.province AS miller_province,
            sp.postal_code AS miller_postal_code,
            mu.first_name AS miller_owner_first_name,
            mu.middle_initial AS miller_owner_middle_initial,
            mu.last_name AS miller_owner_last_name,
            mu.suffix AS miller_owner_suffix,
            dr.target_arrival_date,
            dr.required_by_date,
            fp.product_image AS farm_product_image,
            fp.stock_quantity_kg AS inventory_stock_quantity_kg,
            fp.product_status AS inventory_product_status
        FROM inbound_order io
        JOIN farm_profile fprof ON fprof.farm_profile_id = io.farm_profile_id
        LEFT JOIN supplier_profiles sp ON sp.supplier_profile_id = io.supplier_profile_id
        LEFT JOIN users mu ON mu.user_id = sp.user_id
        LEFT JOIN (
            SELECT
                inbound_order_id,
                MAX(target_arrival_date) AS target_arrival_date,
                MAX(required_by_date) AS required_by_date
            FROM miller_inbound_date_requirements
            GROUP BY inbound_order_id
        ) dr ON dr.inbound_order_id = io.inbound_order_id
        LEFT JOIN existing_grainrise_farmer_products fp ON fp.farm_product_id = io.farm_product_id
        WHERE {where_sql}
        ORDER BY {order_by_sql}
        LIMIT %s OFFSET %s
    """

    data_params = params + [page_size, offset]

    with connection.cursor() as cursor:
        cursor.execute(data_sql, data_params)
        rows = _rows_to_dicts(cursor)

    orders = []
    for r in rows:
        miller_addr = format_complete_address(
            r.get("miller_street_address"),
            r.get("miller_barangay"),
            r.get("miller_municipality"),
            r.get("miller_province"),
            r.get("miller_postal_code"),
        )
        owner_name = format_owner_name(
            r.get("miller_owner_first_name"),
            r.get("miller_owner_middle_initial"),
            r.get("miller_owner_last_name"),
            r.get("miller_owner_suffix"),
        )
        raw_qty = float(r.get("ordered_quantity") or 0)
        created_dt = r.get("created_at")

        photo_source = r.get("product_photo") or r.get("farm_product_image")
        selling_price = r.get("farmer_selling_price_per_kg")
        terms = r.get("farmer_terms")

        orders.append({
            "inbound_order_id": r["inbound_order_id"],
            "batch_no": r.get("batch_no") or "—",
            "miller_branch_name": r.get("miller_branch_name") or "Miller Branch",
            "miller_address": miller_addr,
            "miller_owner_name": owner_name,
            "product_name": r.get("product_name") or "Rice Product",
            "ordered_quantity": raw_qty,
            "ordered_quantity_formatted": format_readable_qty(raw_qty),
            "product_photo": _resolve_photo_url(photo_source),
            "farmer_selling_price_per_kg": float(selling_price) if selling_price is not None else None,
            "farmer_terms": terms if terms else None,
            "target_arrival_date": format_readable_date(r.get("target_arrival_date") or r.get("expected_arrival_date")),
            "required_by_date": format_readable_date(r.get("required_by_date")),
            "status": str(r.get("status") or "ordered").lower(),
            "created_at": created_dt.isoformat() if created_dt else None,
            "created_at_formatted": format_readable_date(created_dt),
        })

    return {
        "orders": orders,
        "pagination": {
            "page": page,
            "limit": page_size,
            "total": total_count,
            "total_pages": total_pages,
        },
    }


def get_farmer_miller_order_detail(farmer_user_id, inbound_order_id, farm_profile_id=None):
    """
    Retrieve comprehensive details for an inbound order assigned to the authenticated Farmer.
    """
    if not farmer_user_id or not inbound_order_id:
        return None

    where_clauses = [
        "io.inbound_order_id = %s",
        "fprof.user_id = %s",
    ]
    params = [inbound_order_id, farmer_user_id]

    if farm_profile_id:
        where_clauses.append("io.farm_profile_id = %s")
        params.append(farm_profile_id)

    where_sql = " AND ".join(where_clauses)

    sql = f"""
        SELECT
            io.inbound_order_id,
            io.batch_no,
            io.product_name,
            io.product_description,
            io.product_photo,
            io.ordered_quantity,
            io.expected_arrival_date,
            io.farmer_selling_price_per_kg,
            io.farmer_terms,
            io.status,
            io.created_at,
            io.updated_at,
            io.farm_profile_id,
            io.farm_product_id,
            sp.supplier_profile_id,
            sp.business_name AS miller_branch_name,
            sp.street_address AS miller_street_address,
            sp.barangay AS miller_barangay,
            sp.municipality AS miller_municipality,
            sp.province AS miller_province,
            sp.postal_code AS miller_postal_code,
            sp.official_email AS miller_email,
            sp.official_contact_number AS miller_contact_number,
            mu.user_id AS miller_owner_user_id,
            mu.first_name AS miller_owner_first_name,
            mu.middle_initial AS miller_owner_middle_initial,
            mu.last_name AS miller_owner_last_name,
            mu.suffix AS miller_owner_suffix,
            dr.target_arrival_date,
            dr.required_by_date,
            fp.product_image AS farm_product_image,
            fp.stock_quantity_kg AS inventory_stock_quantity_kg,
            fp.product_status AS inventory_product_status,
            fp.rice_variety AS inventory_rice_variety,
            fp.product_type AS inventory_product_type
        FROM inbound_order io
        JOIN farm_profile fprof ON fprof.farm_profile_id = io.farm_profile_id
        LEFT JOIN supplier_profiles sp ON sp.supplier_profile_id = io.supplier_profile_id
        LEFT JOIN users mu ON mu.user_id = sp.user_id
        LEFT JOIN (
            SELECT
                inbound_order_id,
                MAX(target_arrival_date) AS target_arrival_date,
                MAX(required_by_date) AS required_by_date
            FROM miller_inbound_date_requirements
            GROUP BY inbound_order_id
        ) dr ON dr.inbound_order_id = io.inbound_order_id
        LEFT JOIN existing_grainrise_farmer_products fp ON fp.farm_product_id = io.farm_product_id
        WHERE {where_sql}
        LIMIT 1
    """

    with connection.cursor() as cursor:
        cursor.execute(sql, params)
        r = _row_to_dict(cursor)

    if not r:
        return None

    miller_addr = format_complete_address(
        r.get("miller_street_address"),
        r.get("miller_barangay"),
        r.get("miller_municipality"),
        r.get("miller_province"),
        r.get("miller_postal_code"),
    )
    owner_name = format_owner_name(
        r.get("miller_owner_first_name"),
        r.get("miller_owner_middle_initial"),
        r.get("miller_owner_last_name"),
        r.get("miller_owner_suffix"),
    )
    raw_qty = float(r.get("ordered_quantity") or 0)
    created_dt = r.get("created_at")
    photo_source = r.get("product_photo") or r.get("farm_product_image")

    # Selling price / terms: N/A before confirmation
    selling_price = r.get("farmer_selling_price_per_kg")
    terms = r.get("farmer_terms")
    current_status = str(r.get("status") or "ordered").lower()

    # Rejection reason lookup for declined orders
    rejection_reason = None
    if current_status == "farmer_declined":
        try:
            with connection.cursor() as msg_cursor:
                msg_cursor.execute(
                    """
                    SELECT message_content
                    FROM messages
                    WHERE sender_user_id = %s
                      AND (receiver_user_id = %s OR receiver_supplier_profile_id = %s)
                      AND message_content LIKE %s
                    ORDER BY message_id DESC
                    LIMIT 1
                    """,
                    [
                        farmer_user_id,
                        r.get("miller_owner_user_id"),
                        r.get("supplier_profile_id"),
                        f"%Your order of {r.get('product_name')}%declined due to:%",
                    ],
                )
                msg_row = msg_cursor.fetchone()
                if msg_row and msg_row[0]:
                    content = msg_row[0]
                    if "declined due to:" in content:
                        rejection_reason = content.split("declined due to:", 1)[1].strip()
        except Exception:
            rejection_reason = None

    return {
        "inbound_order_id": r["inbound_order_id"],
        "batch_no": r.get("batch_no") or "—",
        "farm_profile_id": r.get("farm_profile_id"),
        "farm_product_id": r.get("farm_product_id"),
        "product_name": r.get("product_name") or "Rice Product",
        "product_description": r.get("product_description") or "",
        "product_photo": _resolve_photo_url(photo_source),
        "ordered_quantity": raw_qty,
        "ordered_quantity_formatted": format_readable_qty(raw_qty),
        "inventory_stock_quantity_kg": float(r["inventory_stock_quantity_kg"]) if r.get("inventory_stock_quantity_kg") is not None else None,
        "inventory_product_status": r.get("inventory_product_status"),
        "inventory_rice_variety": r.get("inventory_rice_variety"),
        "inventory_product_type": r.get("inventory_product_type"),
        "farmer_selling_price_per_kg": float(selling_price) if selling_price is not None else None,
        "farmer_terms": terms if terms else None,
        "target_arrival_date": format_readable_date(r.get("target_arrival_date") or r.get("expected_arrival_date")),
        "required_by_date": format_readable_date(r.get("required_by_date")),
        "miller_branch_name": r.get("miller_branch_name") or "Miller Branch",
        "miller_address": miller_addr,
        "miller_owner_name": owner_name,
        "miller_email": r.get("miller_email") or "",
        "miller_contact_number": r.get("miller_contact_number") or "",
        "status": current_status,
        "rejection_reason": rejection_reason,
        "created_at": created_dt.isoformat() if created_dt else None,
        "created_at_formatted": format_readable_date(created_dt),
    }

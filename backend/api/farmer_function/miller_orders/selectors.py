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
        where_clauses.append(
            "LOWER(TRIM(io.status)) IN ('farmer_confirmed', 'farmer_declined', 'partially_received', 'partially received', 'received')"
        )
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
            fp.product_status AS inventory_product_status,
            COALESCE(pay_agg.total_receiving_count, 0) AS total_receiving_count,
            COALESCE(pay_agg.paid_count, 0) AS paid_count,
            COALESCE(pay_agg.requested_count, 0) AS requested_count,
            COALESCE(pay_agg.pending_count, 0) AS pending_count,
            COALESCE(pay_agg.total_paid_amount, 0) AS total_paid_amount,
            COALESCE(pay_agg.total_received_good_kg, 0) AS total_received_good_kg,
            pay_agg.latest_paid_at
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
        LEFT JOIN (
            SELECT
                iph.order_id,
                iph.supplier_profile_id,
                COUNT(*) AS total_receiving_count,
                SUM(CASE WHEN LOWER(TRIM(iph.status)) = 'paid' THEN 1 ELSE 0 END) AS paid_count,
                SUM(CASE WHEN LOWER(TRIM(iph.status)) = 'request_to_pay' THEN 1 ELSE 0 END) AS requested_count,
                SUM(CASE WHEN LOWER(TRIM(iph.status)) = 'pending' THEN 1 ELSE 0 END) AS pending_count,
                COALESCE(SUM(CASE WHEN LOWER(TRIM(iph.status)) = 'paid' THEN iph.total_price ELSE 0 END), 0) AS total_paid_amount,
                COALESCE(SUM(iph.received_good), 0) AS total_received_good_kg,
                MAX(CASE WHEN LOWER(TRIM(iph.status)) = 'paid' THEN mfpr.paid_at ELSE NULL END) AS latest_paid_at
            FROM inbound_purchase_history iph
            LEFT JOIN miller_finance_payables_payment_references mfpr
                ON mfpr.receiving_id = iph.receiving_id
            GROUP BY iph.order_id, iph.supplier_profile_id
        ) pay_agg
            ON pay_agg.order_id = io.inbound_order_id
           AND pay_agg.supplier_profile_id = io.supplier_profile_id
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

        order_status_val = str(r.get("status") or "ordered").strip().lower()
        paid_cnt = int(r.get("paid_count") or 0)
        requested_cnt = int(r.get("requested_count") or 0)
        pending_cnt = int(r.get("pending_count") or 0)
        total_rec_cnt = int(r.get("total_receiving_count") or 0)
        total_paid_amt = float(r.get("total_paid_amount") or 0.0)
        latest_paid_dt = r.get("latest_paid_at")

        if order_status_val == "farmer_declined":
            payment_status_label = "N/A"
        elif paid_cnt > 0 and (
            pending_cnt > 0
            or requested_cnt > 0
            or order_status_val in ("partially_received", "partially received")
        ):
            payment_status_label = "Partially Paid"
        elif paid_cnt > 0:
            payment_status_label = "Paid"
        elif requested_cnt > 0:
            payment_status_label = "Payment Requested"
        elif pending_cnt > 0:
            payment_status_label = "Pending"
        else:
            payment_status_label = "Unpaid"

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
            "status": order_status_val,
            "payment_status": payment_status_label,
            "paid_count": paid_cnt,
            "total_receiving_count": total_rec_cnt,
            "total_paid_amount": total_paid_amt,
            "latest_paid_at": latest_paid_dt.isoformat() if latest_paid_dt else None,
            "latest_paid_at_formatted": format_readable_date(latest_paid_dt) if latest_paid_dt else "N/A",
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

    # Receiving & Payment records scoped strictly to this order & farm_profile_id
    payment_records = []
    paid_count = 0
    requested_count = 0
    pending_count = 0
    total_paid_amount = 0.0
    total_received_good_kg = 0.0

    with connection.cursor() as pay_cursor:
        pay_cursor.execute(
            """
            SELECT
                iph.receiving_id,
                iph.receiving_reference_no,
                iph.total_received,
                iph.received_good,
                iph.received_bad,
                iph.price_per_kg,
                iph.total_price,
                iph.status AS receiving_status,
                iph.received_at,
                mfpr.payment_method,
                mfpr.payment_reference_id,
                mfpr.requested_at,
                mfpr.paid_at
            FROM inbound_purchase_history iph
            LEFT JOIN miller_finance_payables_payment_references mfpr
                ON mfpr.payable_reference_id = (
                    SELECT MAX(m2.payable_reference_id)
                    FROM miller_finance_payables_payment_references m2
                    WHERE m2.receiving_id = iph.receiving_id
                )
            WHERE iph.order_id = %s
              AND iph.supplier_profile_id = %s
              AND (iph.farm_profile_id = %s OR iph.farm_profile_id IS NULL)
            ORDER BY iph.received_at DESC, iph.receiving_id DESC
            """,
            [
                r["inbound_order_id"],
                r.get("supplier_profile_id"),
                r.get("farm_profile_id"),
            ],
        )
        pay_rows = _rows_to_dicts(pay_cursor)

    for pr in pay_rows:
        rec_status = str(pr.get("receiving_status") or "pending").strip().lower()
        is_paid = rec_status == "paid"
        if is_paid:
            paid_count += 1
            pay_label = "Paid"
        elif rec_status == "request_to_pay":
            requested_count += 1
            pay_label = "Payment Requested"
        else:
            pending_count += 1
            pay_label = "Pending"

        good_kg = float(pr.get("received_good") or 0.0)
        bad_kg = float(pr.get("received_bad") or 0.0)
        tot_rec_kg = float(pr.get("total_received") or 0.0)
        unit_price = float(pr.get("price_per_kg") or 0.0)
        line_amount = float(pr.get("total_price") or 0.0)

        total_received_good_kg += good_kg
        if is_paid:
            total_paid_amount += line_amount

        rec_dt = pr.get("received_at")
        paid_dt = pr.get("paid_at") if is_paid else None
        payment_records.append({
            "receiving_id": pr["receiving_id"],
            "receiving_reference_no": pr.get("receiving_reference_no") or "N/A",
            "total_received": tot_rec_kg,
            "total_received_formatted": format_readable_qty(tot_rec_kg),
            "received_good": good_kg,
            "received_good_formatted": format_readable_qty(good_kg),
            "received_bad": bad_kg,
            "received_bad_formatted": format_readable_qty(bad_kg),
            "price_per_kg": unit_price,
            "amount": line_amount,
            "status_raw": rec_status,
            "payment_status": pay_label,
            "is_paid": is_paid,
            "received_at": rec_dt.isoformat() if rec_dt else None,
            "received_at_formatted": format_readable_date(rec_dt),
            "payment_method": (pr.get("payment_method") or "N/A") if is_paid else "N/A",
            "payment_reference_id": (pr.get("payment_reference_id") or "N/A") if is_paid else "N/A",
            "paid_at": paid_dt.isoformat() if paid_dt else None,
            "paid_at_formatted": format_readable_date(paid_dt) if is_paid and paid_dt else "N/A",
        })

    if current_status == "farmer_declined":
        overall_payment_status = "N/A"
    elif paid_count > 0 and (
        pending_count > 0
        or requested_count > 0
        or current_status in ("partially_received", "partially received")
    ):
        overall_payment_status = "Partially Paid"
    elif paid_count > 0:
        overall_payment_status = "Paid"
    elif requested_count > 0:
        overall_payment_status = "Payment Requested"
    elif pending_count > 0:
        overall_payment_status = "Pending"
    else:
        overall_payment_status = "Unpaid"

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
        "payment_status": overall_payment_status,
        "payment_summary": {
            "payment_status": overall_payment_status,
            "paid_count": paid_count,
            "requested_count": requested_count,
            "pending_count": pending_count,
            "total_receiving_count": len(payment_records),
            "total_paid_amount": round(total_paid_amount, 2),
            "total_received_good_kg": round(total_received_good_kg, 2),
        },
        "payment_records": payment_records,
        "created_at": created_dt.isoformat() if created_dt else None,
        "created_at_formatted": format_readable_date(created_dt),
    }

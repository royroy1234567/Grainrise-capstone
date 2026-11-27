from django.db import connection
from api.miller_function.suppliers.selectors import (
    _rows_to_dicts,
    _row_to_dict,
    get_supplier_deliveries_and_ratings,
    _format_date,
    _shape_farm_row,
    _farm_rating_and_last_receiving,
)


def list_procurement_suppliers(supplier_profile_id):
    """
    Retrieve all farmer_contacts belonging strictly to the procurement employee's
    assigned branch (supplier_profile_id derived from employee JWT session).
    """
    sql = """
        SELECT
            fc.farmer_contact_id,
            fc.farmer_contact_id AS id,
            fc.supplier_profile_id,
            fc.supplier_farm,
            fc.organization,
            fc.contact_person,
            fc.contact_number,
            fc.email,
            fc.address,
            fc.status,
            sp.business_name AS branch_name,
            (
                SELECT ROUND(AVG(fp.farmer_rating), 1)
                FROM farmer_performance fp
                WHERE fp.farmer_contact_id = fc.farmer_contact_id
            ) AS performance_rating,
            (
                SELECT ROUND(AVG(fp.farmer_rating), 1)
                FROM farmer_performance fp
                WHERE fp.farmer_contact_id = fc.farmer_contact_id
            ) AS avg_rating,
            (
                SELECT COUNT(fp.farmer_rating)
                FROM farmer_performance fp
                WHERE fp.farmer_contact_id = fc.farmer_contact_id
            ) AS rating_count,
            (
                SELECT MAX(iph.received_at)
                FROM inbound_purchase_history iph
                WHERE iph.farmer_contact_id = fc.farmer_contact_id
                  AND iph.supplier_profile_id = %s
            ) AS latest_delivery,
            (
                SELECT MIN(iph.received_at)
                FROM inbound_purchase_history iph
                WHERE iph.farmer_contact_id = fc.farmer_contact_id
                  AND iph.supplier_profile_id = %s
            ) AS oldest_delivery
        FROM farmer_contacts fc
        INNER JOIN supplier_profiles sp
            ON sp.supplier_profile_id = fc.supplier_profile_id
        WHERE fc.supplier_profile_id = %s
        ORDER BY fc.farmer_contact_id DESC
    """
    params = [supplier_profile_id, supplier_profile_id, supplier_profile_id]

    with connection.cursor() as cursor:
        cursor.execute(sql, params)
        rows = _rows_to_dicts(cursor)

    for row in rows:
        if row.get("performance_rating") is not None:
            row["performance_rating"] = float(row["performance_rating"])
        if row.get("avg_rating") is not None:
            row["avg_rating"] = float(row["avg_rating"])
        if row.get("rating_count") is not None:
            row["rating_count"] = int(row["rating_count"])
        if row.get("latest_delivery"):
            ld = row["latest_delivery"]
            if hasattr(ld, "strftime"):
                row["latest_delivery_formatted"] = ld.strftime("%b %d, %Y")
            row["latest_delivery"] = str(row["latest_delivery"])
        if row.get("oldest_delivery"):
            row["oldest_delivery"] = str(row["oldest_delivery"])

    return rows


def get_procurement_supplier_detail(supplier_profile_id, supplier_id):
    """
    Retrieve a single farmer_contact by id, ensuring it strictly belongs
    to the procurement employee's branch.
    """
    sql = """
        SELECT
            fc.farmer_contact_id,
            fc.farmer_contact_id AS id,
            fc.supplier_profile_id,
            fc.supplier_farm,
            fc.organization,
            fc.contact_person,
            fc.contact_number,
            fc.email,
            fc.address,
            fc.status,
            sp.business_name AS branch_name,
            (
                SELECT ROUND(AVG(fp.farmer_rating), 1)
                FROM farmer_performance fp
                WHERE fp.farmer_contact_id = fc.farmer_contact_id
            ) AS performance_rating,
            (
                SELECT ROUND(AVG(fp.farmer_rating), 1)
                FROM farmer_performance fp
                WHERE fp.farmer_contact_id = fc.farmer_contact_id
            ) AS avg_rating,
            (
                SELECT COUNT(fp.farmer_rating)
                FROM farmer_performance fp
                WHERE fp.farmer_contact_id = fc.farmer_contact_id
            ) AS rating_count,
            (
                SELECT MAX(iph.received_at)
                FROM inbound_purchase_history iph
                WHERE iph.farmer_contact_id = fc.farmer_contact_id
                  AND iph.supplier_profile_id = %s
            ) AS latest_delivery
        FROM farmer_contacts fc
        INNER JOIN supplier_profiles sp
            ON sp.supplier_profile_id = fc.supplier_profile_id
        WHERE fc.farmer_contact_id = %s
          AND fc.supplier_profile_id = %s
        LIMIT 1
    """
    params = [supplier_profile_id, supplier_id, supplier_profile_id]

    with connection.cursor() as cursor:
        cursor.execute(sql, params)
        row = _row_to_dict(cursor)

    if row:
        if row.get("performance_rating") is not None:
            row["performance_rating"] = float(row["performance_rating"])
        if row.get("avg_rating") is not None:
            row["avg_rating"] = float(row["avg_rating"])
        if row.get("rating_count") is not None:
            row["rating_count"] = int(row["rating_count"])
        if row.get("latest_delivery"):
            ld = row["latest_delivery"]
            if hasattr(ld, "strftime"):
                row["latest_delivery_formatted"] = ld.strftime("%b %d, %Y")
            row["latest_delivery"] = str(row["latest_delivery"])

        # Fetch deliveries and ratings scoped to this branch
        row["deliveries_and_ratings"] = get_supplier_deliveries_and_ratings(
            supplier_id, supplier_profile_id=supplier_profile_id
        )

    return row


def list_procurement_grainrise_farmers(supplier_profile_id):
    """
    List all active registered GRAINRISE Farmers (farm_profile + active farmer users),
    with ratings and last receiving date scoped strictly to the procurement employee's
    assigned Miller branch (supplier_profile_id).
    """
    owned_branch_ids = [supplier_profile_id]
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                fp.farm_profile_id,
                fp.user_id,
                fp.farm_lot_name,
                fp.street_address,
                fp.municipality,
                fp.province,
                fp.postal_code,
                fp.total_farm_area_hectares,
                fp.land_ownership_status,
                fp.rice_variety_currently_planted,
                fp.cropping_cycles_per_year,
                fp.rsbsa_number,
                u.first_name,
                u.middle_initial,
                u.last_name,
                u.suffix,
                u.email,
                u.contact_number,
                u.status AS user_status
            FROM farm_profile fp
            INNER JOIN users u ON u.user_id = fp.user_id
            WHERE LOWER(TRIM(u.user_role)) = 'farmer'
              AND LOWER(TRIM(u.status)) = 'active'
            ORDER BY fp.farm_lot_name ASC, fp.farm_profile_id ASC
            """
        )
        rows = _rows_to_dicts(cursor)

    results = []
    for row in rows:
        rating, rating_count, last_received = _farm_rating_and_last_receiving(
            row["farm_profile_id"], owned_branch_ids
        )
        results.append(_shape_farm_row(row, rating, rating_count, last_received))
    return results


def get_procurement_grainrise_farmer_detail(supplier_profile_id, farm_profile_id):
    """
    Strictly read-only detail for a registered GRAINRISE Farmer, with Active Purchase
    and Procurement History scoped strictly to the employee's assigned branch.
    """
    owned_branch_ids = [supplier_profile_id]
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                fp.farm_profile_id,
                fp.user_id,
                fp.farm_lot_name,
                fp.street_address,
                fp.municipality,
                fp.province,
                fp.postal_code,
                fp.total_farm_area_hectares,
                fp.land_ownership_status,
                fp.rice_variety_currently_planted,
                fp.cropping_cycles_per_year,
                fp.rsbsa_number,
                u.first_name,
                u.middle_initial,
                u.last_name,
                u.suffix,
                u.email,
                u.contact_number,
                u.status AS user_status
            FROM farm_profile fp
            INNER JOIN users u ON u.user_id = fp.user_id
            WHERE fp.farm_profile_id = %s
              AND LOWER(TRIM(u.user_role)) = 'farmer'
              AND LOWER(TRIM(u.status)) = 'active'
            LIMIT 1
            """,
            [farm_profile_id],
        )
        row = _row_to_dict(cursor)

    if not row:
        return None

    rating, rating_count, last_received = _farm_rating_and_last_receiving(
        farm_profile_id, owned_branch_ids
    )
    farmer = _shape_farm_row(row, rating, rating_count, last_received)

    with connection.cursor() as cursor:
        # Active purchases for this branch only
        cursor.execute(
            """
            SELECT
                io.inbound_order_id,
                io.batch_no,
                io.product_name,
                io.ordered_quantity,
                io.expected_arrival_date,
                io.status,
                io.created_at,
                sp.business_name AS branch_name
            FROM inbound_order io
            INNER JOIN supplier_profiles sp ON sp.supplier_profile_id = io.supplier_profile_id
            WHERE io.farm_profile_id = %s
              AND io.supplier_profile_id = %s
              AND LOWER(TRIM(io.status)) NOT IN ('received', 'declined', 'farmer_declined')
            ORDER BY io.created_at DESC, io.inbound_order_id DESC
            """,
            [farm_profile_id, supplier_profile_id],
        )
        active_rows = _rows_to_dicts(cursor)

        # Procurement receiving history for this branch only
        cursor.execute(
            """
            SELECT
                iph.receiving_id,
                iph.order_id,
                iph.receiving_reference_no,
                iph.total_received,
                iph.received_good,
                iph.received_bad,
                iph.price_per_kg,
                iph.total_price,
                iph.status AS payment_status,
                iph.received_at,
                io.batch_no,
                io.product_name,
                sp.business_name AS branch_name,
                fp_perf.farmer_rating AS rating
            FROM inbound_purchase_history iph
            LEFT JOIN inbound_order io ON io.inbound_order_id = iph.order_id
            INNER JOIN supplier_profiles sp ON sp.supplier_profile_id = iph.supplier_profile_id
            LEFT JOIN farmer_performance fp_perf ON fp_perf.receiving_id = iph.receiving_id
            WHERE COALESCE(iph.farm_profile_id, io.farm_profile_id) = %s
              AND iph.supplier_profile_id = %s
            ORDER BY iph.received_at DESC, iph.receiving_id DESC
            """,
            [farm_profile_id, supplier_profile_id],
        )
        history_rows = _rows_to_dicts(cursor)

    active_purchases = []
    for ar in active_rows:
        active_purchases.append({
            "inbound_order_id": ar["inbound_order_id"],
            "batch_no": ar.get("batch_no") or "—",
            "product_name": ar.get("product_name") or "—",
            "ordered_quantity": float(ar.get("ordered_quantity") or 0),
            "expected_arrival_date": _format_date(ar.get("expected_arrival_date")),
            "status": str(ar.get("status") or "").strip().lower(),
            "created_at": _format_date(ar.get("created_at")),
            "branch_name": ar.get("branch_name") or "",
        })

    procurement_history = []
    for hr in history_rows:
        procurement_history.append({
            "receiving_id": hr["receiving_id"],
            "order_id": hr.get("order_id"),
            "receiving_reference_no": hr.get("receiving_reference_no") or "—",
            "batch_no": hr.get("batch_no") or "—",
            "product_name": hr.get("product_name") or "—",
            "total_received": float(hr.get("total_received") or 0),
            "received_good": float(hr.get("received_good") or 0),
            "received_bad": float(hr.get("received_bad") or 0),
            "price_per_kg": float(hr.get("price_per_kg") or 0),
            "total_price": float(hr.get("total_price") or 0),
            "payment_status": hr.get("payment_status") or "pending",
            "received_date": _format_date(hr.get("received_at")),
            "branch_name": hr.get("branch_name") or "",
            "rating": int(hr["rating"]) if hr.get("rating") is not None else None,
        })

    farmer["active_purchases"] = active_purchases
    farmer["procurement_history"] = procurement_history
    return farmer


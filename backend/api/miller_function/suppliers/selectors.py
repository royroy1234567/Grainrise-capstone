from django.db import connection


def _rows_to_dicts(cursor):
    columns = [column[0] for column in cursor.description]
    return [dict(zip(columns, row)) for row in cursor.fetchall()]


def _row_to_dict(cursor):
    row = cursor.fetchone()
    if row is None:
        return None
    columns = [column[0] for column in cursor.description]
    return dict(zip(columns, row))


def get_supplier_deliveries_and_ratings(farmer_contact_id, supplier_profile_id=None):
    """
    Retrieve historical deliveries and their ratings from farmer_performance
    for a given farmer_contact_id.
    """
    sql = """
        SELECT
            iph.receiving_id,
            iph.receiving_reference_no,
            iph.received_at,
            fp.farmer_rating AS rating,
            io.batch_no,
            io.product_name
        FROM inbound_purchase_history iph
        LEFT JOIN inbound_order io
            ON io.inbound_order_id = iph.order_id
        LEFT JOIN farmer_performance fp
            ON fp.receiving_id = iph.receiving_id
        WHERE iph.farmer_contact_id = %s
    """
    params = [farmer_contact_id]
    if supplier_profile_id:
        sql += " AND iph.supplier_profile_id = %s"
        params.append(supplier_profile_id)
    sql += " ORDER BY iph.received_at DESC, iph.receiving_id DESC"

    with connection.cursor() as cursor:
        cursor.execute(sql, params)
        rows = _rows_to_dicts(cursor)

    for r in rows:
        if r.get("received_at"):
            rec_dt = r["received_at"]
            if hasattr(rec_dt, "strftime"):
                r["received_date"] = rec_dt.strftime("%b %d, %Y")
            r["received_at"] = str(r["received_at"])
        if r.get("rating") is not None:
            r["rating"] = int(r["rating"])

    return rows


def list_miller_suppliers(miller_user_id, branch_id=None):
    """
    Retrieve all farmer_contacts belonging to branches (supplier_profiles)
    owned by the authenticated Miller Manager.

    Security:
    - Authoritative owner is resolved strictly from request.grainrise_miller_id (derived from JWT).
    - Returns only records where supplier_profiles.user_id = miller_user_id.
    - If branch_id is specified, filters by supplier_profile_id while strictly enforcing user_id ownership.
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
            ) AS latest_delivery,
            (
                SELECT MIN(iph.received_at)
                FROM inbound_purchase_history iph
                WHERE iph.farmer_contact_id = fc.farmer_contact_id
            ) AS oldest_delivery
        FROM farmer_contacts fc
        INNER JOIN supplier_profiles sp
            ON sp.supplier_profile_id = fc.supplier_profile_id
        WHERE sp.user_id = %s
    """
    params = [miller_user_id]

    if branch_id and str(branch_id).lower() != "all":
        try:
            b_id = int(branch_id)
            sql += " AND fc.supplier_profile_id = %s"
            params.append(b_id)
        except (ValueError, TypeError):
            pass

    sql += " ORDER BY fc.farmer_contact_id DESC"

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


def get_miller_supplier_by_id(miller_user_id, supplier_id):
    """
    Retrieve a single farmer_contact by id and verify ownership by the authenticated Miller.
    """
    with connection.cursor() as cursor:
        cursor.execute(
            """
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
                ) AS latest_delivery
            FROM farmer_contacts fc
            INNER JOIN supplier_profiles sp
                ON sp.supplier_profile_id = fc.supplier_profile_id
            WHERE fc.farmer_contact_id = %s
              AND sp.user_id = %s
            LIMIT 1
            """,
            [supplier_id, miller_user_id],
        )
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

        # Attach deliveries and ratings list
        row["deliveries_and_ratings"] = get_supplier_deliveries_and_ratings(
            farmer_contact_id=row["farmer_contact_id"],
            supplier_profile_id=row["supplier_profile_id"],
        )

    return row


def list_supplier_active_orders(miller_user_id, supplier_id):
    """
    Load active orders from inbound_order for a given supplier where status = 'ordered',
    protected by Miller ownership.
    """
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                io.inbound_order_id,
                io.inbound_order_id AS id,
                io.supplier_profile_id,
                io.farmer_contact_id,
                io.batch_no,
                io.product_name,
                io.product_description,
                io.product_photo,
                io.ordered_quantity,
                io.expected_arrival_date,
                io.status,
                io.created_at,
                io.updated_at
            FROM inbound_order io
            INNER JOIN supplier_profiles sp
                ON sp.supplier_profile_id = io.supplier_profile_id
            WHERE io.farmer_contact_id = %s
              AND sp.user_id = %s
              AND io.status IN ('ordered', 'partially_received', 'partially received')
            ORDER BY io.expected_arrival_date ASC, io.inbound_order_id DESC
            """,
            [supplier_id, miller_user_id],
        )
        rows = _rows_to_dicts(cursor)
        for row in rows:
            if row.get("ordered_quantity") is not None:
                row["ordered_quantity"] = float(row["ordered_quantity"])
            if row.get("expected_arrival_date"):
                row["expected_arrival_date"] = str(row["expected_arrival_date"])
            if row.get("created_at"):
                row["created_at"] = str(row["created_at"])
            if row.get("updated_at"):
                row["updated_at"] = str(row["updated_at"])
        return rows


def list_supplier_purchase_history(miller_user_id, supplier_id):
    """
    Load purchase history for a given supplier using inbound_purchase_history
    joined with inbound_order, where inbound_order.status IN ('received', 'partially_received'),
    protected by Miller ownership.
    """
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                iph.receiving_id,
                iph.receiving_id AS id,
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
                io.product_description,
                io.product_photo,
                io.ordered_quantity,
                io.expected_arrival_date,
                io.status AS fulfillment_status
            FROM inbound_purchase_history iph
            INNER JOIN inbound_order io
                ON io.inbound_order_id = iph.order_id
            INNER JOIN supplier_profiles sp
                ON sp.supplier_profile_id = iph.supplier_profile_id
            WHERE iph.farmer_contact_id = %s
              AND sp.user_id = %s
              AND io.status IN ('received', 'partially_received', 'partially received')
            ORDER BY iph.receiving_id DESC
            """,
            [supplier_id, miller_user_id],
        )
        rows = _rows_to_dicts(cursor)
        for row in rows:
            for num_col in ("total_received", "received_good", "received_bad", "price_per_kg", "total_price", "ordered_quantity"):
                if row.get(num_col) is not None:
                    row[num_col] = float(row[num_col])
            if row.get("expected_arrival_date"):
                row["expected_arrival_date"] = str(row["expected_arrival_date"])
            if row.get("received_at"):
                rec_dt = row["received_at"]
                if hasattr(rec_dt, "strftime"):
                    row["received_date"] = rec_dt.strftime("%b %d, %Y")
                row["received_at"] = str(row["received_at"])
        return rows



# ==============================================================================
# REGISTERED (GRAINRISE) FARMERS — READ-ONLY
#
# Registered farmers are farm_profile rows whose owner is an active `farmer` user.
# There is no direct farmer<->branch table; the relationship with a Miller is derived
# strictly from inbound_order.farm_profile_id (and inbound_purchase_history /
# farmer_performance linked through it). Every transaction, rating, and date below is
# limited to branches owned by the authenticated Miller (supplier_profiles.user_id).
# ==============================================================================

_ACTIVE_FARMER_ORDER_STATUSES = (
    "requested",
    "ordered",
    "farmer_confirmed",
    "partially_received",
    "partially received",
)


def _format_date(value):
    if not value:
        return None
    if hasattr(value, "strftime"):
        return value.strftime("%b %d, %Y")
    return str(value)


def _get_owned_branch_ids(miller_user_id):
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT supplier_profile_id
            FROM supplier_profiles
            WHERE user_id = %s
            ORDER BY supplier_profile_id ASC
            """,
            [miller_user_id],
        )
        return [r[0] for r in cursor.fetchall()]


def _farm_address(row):
    parts = [
        row.get("street_address"),
        row.get("municipality"),
        row.get("province"),
        row.get("postal_code"),
    ]
    return ", ".join(str(p).strip() for p in parts if p and str(p).strip()) or "No address specified"


def _shape_farm_row(row, rating=None, rating_count=0, last_received=None):
    area = row.get("total_farm_area_hectares")
    return {
        "farm_profile_id": row["farm_profile_id"],
        "id": row["farm_profile_id"],
        "farm_name": row.get("farm_lot_name") or "Unnamed Farm",
        "farmer_user_id": row.get("farmer_user_id"),
        "farmer_name": (row.get("farmer_name") or "").strip() or "Farmer",
        "contact_number": row.get("contact_number") or "",
        "email": row.get("email") or "",
        "address": _farm_address(row),
        "rice_variety": row.get("rice_variety_currently_planted") or "",
        "farm_area_hectares": float(area) if area is not None else None,
        "avg_rating": float(rating) if rating is not None else None,
        "rating_count": int(rating_count or 0),
        "last_receiving_date": _format_date(last_received),
        "last_received_at": str(last_received) if last_received else None,
    }


_FARM_SELECT = """
    SELECT
        fp.farm_profile_id,
        fp.farm_lot_name,
        fp.street_address,
        fp.municipality,
        fp.province,
        fp.postal_code,
        fp.total_farm_area_hectares,
        fp.rice_variety_currently_planted,
        u.user_id AS farmer_user_id,
        CONCAT_WS(' ', u.first_name, NULLIF(u.middle_initial, ''), u.last_name, NULLIF(u.suffix, '')) AS farmer_name,
        u.email,
        u.contact_number
    FROM farm_profile fp
    INNER JOIN users u
        ON u.user_id = fp.user_id
    WHERE u.status = 'active'
      AND u.user_role = 'farmer'
"""


def _farm_rating_and_last_receiving(farm_profile_id, owned_branch_ids):
    """
    Average rating / count / latest receiving for a farm, strictly limited to
    receiving records of branches owned by the authenticated Miller.
    """
    if not owned_branch_ids:
        return None, 0, None
    placeholders = ",".join(["%s"] * len(owned_branch_ids))
    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT ROUND(AVG(fpf.farmer_rating), 1), COUNT(fpf.farmer_rating)
            FROM farmer_performance fpf
            INNER JOIN inbound_purchase_history iph
                ON iph.receiving_id = fpf.receiving_id
            INNER JOIN inbound_order io
                ON io.inbound_order_id = iph.order_id
            WHERE COALESCE(fpf.farm_profile_id, iph.farm_profile_id, io.farm_profile_id) = %s
              AND iph.supplier_profile_id IN ({placeholders})
            """,
            [farm_profile_id] + list(owned_branch_ids),
        )
        rating_row = cursor.fetchone()

        cursor.execute(
            f"""
            SELECT MAX(iph.received_at)
            FROM inbound_purchase_history iph
            INNER JOIN inbound_order io
                ON io.inbound_order_id = iph.order_id
            WHERE COALESCE(iph.farm_profile_id, io.farm_profile_id) = %s
              AND iph.supplier_profile_id IN ({placeholders})
            """,
            [farm_profile_id] + list(owned_branch_ids),
        )
        last_row = cursor.fetchone()

    rating = rating_row[0] if rating_row else None
    count = rating_row[1] if rating_row else 0
    last_received = last_row[0] if last_row else None
    return rating, count, last_received


def list_grainrise_farmers(miller_user_id):
    """
    List every active registered farm (valid farm_profile + active Farmer account).
    Ratings and last receiving only reflect this Miller's own branches.
    """
    owned_branch_ids = _get_owned_branch_ids(miller_user_id)

    with connection.cursor() as cursor:
        cursor.execute(_FARM_SELECT + " ORDER BY fp.farm_lot_name ASC, fp.farm_profile_id ASC")
        farms = _rows_to_dicts(cursor)

    results = []
    for farm in farms:
        rating, count, last_received = _farm_rating_and_last_receiving(
            farm["farm_profile_id"], owned_branch_ids
        )
        results.append(_shape_farm_row(farm, rating, count, last_received))
    return results


def get_grainrise_farmer_detail(miller_user_id, farm_profile_id):
    """
    Registered farm profile with Active Purchases and Purchase History restricted to
    branches owned by the authenticated Miller.
    """
    owned_branch_ids = _get_owned_branch_ids(miller_user_id)

    with connection.cursor() as cursor:
        cursor.execute(
            _FARM_SELECT + " AND fp.farm_profile_id = %s LIMIT 1",
            [farm_profile_id],
        )
        farm = _row_to_dict(cursor)

    if not farm:
        return None

    rating, count, last_received = _farm_rating_and_last_receiving(
        farm["farm_profile_id"], owned_branch_ids
    )
    detail = _shape_farm_row(farm, rating, count, last_received)

    active_orders = []
    purchase_history = []

    if owned_branch_ids:
        status_placeholders = ",".join(["%s"] * len(_ACTIVE_FARMER_ORDER_STATUSES))
        with connection.cursor() as cursor:
            cursor.execute(
                f"""
                SELECT
                    io.inbound_order_id,
                    io.batch_no,
                    io.product_name,
                    io.product_description,
                    io.product_photo,
                    io.ordered_quantity,
                    io.expected_arrival_date,
                    io.farmer_selling_price_per_kg,
                    io.status,
                    io.created_at,
                    sp.business_name AS branch_name
                FROM inbound_order io
                INNER JOIN supplier_profiles sp
                    ON sp.supplier_profile_id = io.supplier_profile_id
                WHERE io.farm_profile_id = %s
                  AND sp.user_id = %s
                  AND LOWER(io.status) IN ({status_placeholders})
                ORDER BY io.created_at DESC, io.inbound_order_id DESC
                """,
                [farm_profile_id, miller_user_id] + list(_ACTIVE_FARMER_ORDER_STATUSES),
            )
            order_rows = _rows_to_dicts(cursor)

        for o in order_rows:
            raw_status = str(o.get("status") or "").strip()
            active_orders.append({
                "inbound_order_id": o["inbound_order_id"],
                "id": o["inbound_order_id"],
                "batch_no": o.get("batch_no"),
                "product_name": o.get("product_name"),
                "product_description": o.get("product_description") or "",
                "product_photo": o.get("product_photo") or "",
                "ordered_quantity": float(o["ordered_quantity"]) if o.get("ordered_quantity") is not None else None,
                "expected_arrival_date": str(o["expected_arrival_date"]) if o.get("expected_arrival_date") else None,
                "farmer_selling_price_per_kg": (
                    float(o["farmer_selling_price_per_kg"])
                    if o.get("farmer_selling_price_per_kg") is not None else None
                ),
                "status": raw_status,
                "status_label": raw_status.replace("_", " ").title(),
                "branch_name": o.get("branch_name"),
                "created_at": str(o["created_at"]) if o.get("created_at") else None,
                "farm_name": detail["farm_name"],
            })

        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT
                    iph.receiving_id,
                    iph.receiving_reference_no,
                    iph.received_at,
                    iph.total_received,
                    iph.received_good,
                    iph.received_bad,
                    iph.price_per_kg,
                    iph.total_price,
                    iph.status AS payment_status,
                    io.batch_no,
                    io.product_name,
                    io.product_photo,
                    sp.business_name AS branch_name,
                    (
                        SELECT MAX(fpf.farmer_rating)
                        FROM farmer_performance fpf
                        WHERE fpf.receiving_id = iph.receiving_id
                    ) AS farmer_rating
                FROM inbound_purchase_history iph
                INNER JOIN inbound_order io
                    ON io.inbound_order_id = iph.order_id
                INNER JOIN supplier_profiles sp
                    ON sp.supplier_profile_id = iph.supplier_profile_id
                WHERE COALESCE(iph.farm_profile_id, io.farm_profile_id) = %s
                  AND sp.user_id = %s
                ORDER BY iph.received_at DESC, iph.receiving_id DESC
                """,
                [farm_profile_id, miller_user_id],
            )
            history_rows = _rows_to_dicts(cursor)

        for h in history_rows:
            rec_dt = h.get("received_at")
            purchase_history.append({
                "receiving_id": h["receiving_id"],
                "id": h["receiving_id"],
                "receiving_reference_no": h.get("receiving_reference_no") or f"REC-{h['receiving_id']}",
                "batch_no": h.get("batch_no"),
                "product_name": h.get("product_name"),
                "product_photo": h.get("product_photo") or "",
                "received_at": str(rec_dt) if rec_dt else None,
                "received_date": _format_date(rec_dt),
                "total_received": float(h["total_received"]) if h.get("total_received") is not None else None,
                "received_good": float(h["received_good"]) if h.get("received_good") is not None else None,
                "received_bad": float(h["received_bad"]) if h.get("received_bad") is not None else None,
                "price_per_kg": float(h["price_per_kg"]) if h.get("price_per_kg") is not None else None,
                "total_price": float(h["total_price"]) if h.get("total_price") is not None else None,
                "payment_status": h.get("payment_status"),
                "branch_name": h.get("branch_name"),
                "farmer_rating": int(h["farmer_rating"]) if h.get("farmer_rating") is not None else None,
            })

    detail["active_orders"] = active_orders
    detail["purchase_history"] = purchase_history
    return detail


def get_grainrise_farmer_receiving_detail(miller_user_id, receiving_id):
    """
    Receiving detail for a registered-farmer purchase. Reuses the existing,
    ownership-scoped Miller receiving-history detail and then labels the supplier
    with the real farm / farmer. Returns None for non-registered or foreign records.
    """
    from api.miller_function.receiving_history.selectors import (
        get_manager_receiving_history_detail,
    )

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT COALESCE(iph.farm_profile_id, io.farm_profile_id)
            FROM inbound_purchase_history iph
            INNER JOIN inbound_order io
                ON io.inbound_order_id = iph.order_id
            INNER JOIN supplier_profiles sp
                ON sp.supplier_profile_id = iph.supplier_profile_id
            WHERE iph.receiving_id = %s
              AND sp.user_id = %s
            LIMIT 1
            """,
            [receiving_id, miller_user_id],
        )
        row = cursor.fetchone()

    if not row or row[0] is None:
        return None

    detail = get_manager_receiving_history_detail(miller_user_id, receiving_id)
    if not detail:
        return None

    with connection.cursor() as cursor:
        cursor.execute(
            _FARM_SELECT + " AND fp.farm_profile_id = %s LIMIT 1",
            [row[0]],
        )
        farm = _row_to_dict(cursor)

    if farm:
        farm_label = farm.get("farm_lot_name") or (farm.get("farmer_name") or "").strip() or "Registered Farmer"
        detail["supplier"] = farm_label
        detail["supplier_name"] = farm_label
    return detail

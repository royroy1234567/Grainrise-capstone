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


def _compute_supplier_display_name(
    *,
    supplier_profile_id=None,
    registered_business_name=None,
    registered_organization_name=None,
    external_business_name=None,
    external_contact_person=None,
):
    """
    Determine supplier display name for both registered GRAINRISE Millers
    (supplier_profiles) and external Non-GRAINRISE suppliers
    (warehouse_nongrainrise_supplier_contacts).
    """
    if supplier_profile_id is not None:
        b_name = str(registered_business_name or "").strip()
        if b_name:
            return b_name
        org_name = str(registered_organization_name or "").strip()
        if org_name:
            return org_name
        return "Registered Miller"

    ext_name = str(external_business_name or "").strip()
    if ext_name:
        return ext_name
    ext_contact = str(external_contact_person or "").strip()
    if ext_contact:
        return ext_contact
    return ""


def _format_product_row(row):
    """Format numeric, date, status, and supplier metadata for clean JSON response."""
    if not row:
        return None
    product = dict(row)
    product["id"] = product.get("product_id")

    if product.get("stock_quantity") is not None:
        product["stock_quantity"] = float(product["stock_quantity"])

    if product.get("unit_cost") is not None:
        product["unit_cost"] = float(product["unit_cost"])
    else:
        product["unit_cost"] = None

    for date_field in ("order_date", "arrival_date", "expiry_date"):
        if product.get(date_field):
            product[date_field] = str(product[date_field])[:10]
        else:
            product[date_field] = None

    product["status"] = str(product.get("status") or "active").strip().lower()

    is_grainrise = product.get("supplier_profile_id") is not None
    product["supplier_source"] = "grainrise" if is_grainrise else "non_grainrise"
    if is_grainrise:
        product["supplier_key"] = f"miller:{product['supplier_profile_id']}"
    elif product.get("warehouse_nongrainrise_supplier_contact_id") is not None:
        product["supplier_key"] = f"external:{product['warehouse_nongrainrise_supplier_contact_id']}"
    else:
        product["supplier_key"] = ""

    product["is_receiving_linked"] = product.get("miller_online_receiving_id") is not None
    product["supplier_display_name"] = _compute_supplier_display_name(
        supplier_profile_id=product.get("supplier_profile_id"),
        registered_business_name=product.get("registered_business_name"),
        registered_organization_name=product.get("registered_organization_name"),
        external_business_name=product.get("external_business_name"),
        external_contact_person=product.get("external_contact_person"),
    )
    return product


def _format_registered_miller_row(row):
    """Format active registered GRAINRISE Miller (supplier_profiles) row."""
    if not row:
        return None
    sp_id = row.get("supplier_profile_id")
    b_name = str(row.get("business_name") or "").strip()
    org_name = str(row.get("organization_name") or "").strip()
    display = b_name or org_name or f"Miller Branch #{sp_id}"
    return {
        "id": sp_id,
        "supplier_profile_id": sp_id,
        "warehouse_nongrainrise_supplier_contact_id": None,
        "supplier_source": "grainrise",
        "supplier_key": f"miller:{sp_id}",
        "business_name": display,
        "organization_name": org_name,
        "owner_name": (row.get("owner_name") or "").strip(),
        "contact_number": row.get("official_contact_number") or "",
        "email": row.get("official_email") or "",
        "status": "active",
        "supplier_display_name": display,
    }


def _format_external_supplier_row(row):
    """Format active branch-owned external supplier contact row."""
    if not row:
        return None
    contact_id = row.get("warehouse_nongrainrise_supplier_contact_id")
    b_name = str(row.get("business_name") or "").strip()
    contact_person = str(row.get("contact_person") or "").strip()
    display = b_name or contact_person or f"External Supplier #{contact_id}"
    return {
        "id": contact_id,
        "supplier_profile_id": None,
        "warehouse_nongrainrise_supplier_contact_id": contact_id,
        "warehouse_profile_id": row.get("warehouse_profile_id"),
        "supplier_source": "non_grainrise",
        "supplier_key": f"external:{contact_id}",
        "business_name": b_name,
        "contact_person": contact_person,
        "contact_number": row.get("contact_number") or "",
        "email": row.get("email") or "",
        "business_address": row.get("business_address") or "",
        "status": str(row.get("status") or "active").strip().lower(),
        "supplier_display_name": display,
    }


def list_warehouse_encoder_products(warehouse_profile_id, status_filter=None):
    """
    Retrieve warehouse products strictly belonging to the authenticated
    `warehouse_profile_id`.

    Optional `status_filter`: 'active' or 'archived'.
    Joins both `supplier_profiles` (registered GRAINRISE Millers),
    `warehouse_nongrainrise_supplier_contacts` (branch-owned external suppliers),
    and `miller_online_customer_receiving_history` (receiving traceability).
    Ordered by `product_id DESC`.
    """
    params = [warehouse_profile_id]
    status_clause = ""
    if status_filter:
        clean_status = str(status_filter).strip().lower()
        status_clause = " AND LOWER(TRIM(wp.status)) = %s"
        params.append(clean_status)

    sql = f"""
        SELECT
            wp.product_id,
            wp.warehouse_profile_id,
            wp.supplier_profile_id,
            wp.warehouse_nongrainrise_supplier_contact_id,
            wp.miller_online_receiving_id,
            wp.product_code,
            wp.product_name,
            wp.product_description,
            wp.product_image,
            wp.order_date,
            wp.arrival_date,
            wp.expiry_date,
            wp.stock_quantity,
            wp.unit_cost,
            wp.shelf_location,
            wp.archive_reason,
            wp.status,
            sp.business_name AS registered_business_name,
            sp.organization_name AS registered_organization_name,
            ngsc.business_name AS external_business_name,
            ngsc.contact_person AS external_contact_person,
            rh.receiving_reference_no AS miller_receiving_reference_no
        FROM warehouse_products wp
        LEFT JOIN supplier_profiles sp
            ON sp.supplier_profile_id = wp.supplier_profile_id
        LEFT JOIN warehouse_nongrainrise_supplier_contacts ngsc
            ON ngsc.warehouse_nongrainrise_supplier_contact_id = wp.warehouse_nongrainrise_supplier_contact_id
           AND ngsc.warehouse_profile_id = wp.warehouse_profile_id
        LEFT JOIN miller_online_customer_receiving_history rh
            ON rh.receiving_id = wp.miller_online_receiving_id
           AND rh.warehouse_buyer_id = wp.warehouse_profile_id
        WHERE wp.warehouse_profile_id = %s{status_clause}
        ORDER BY wp.product_id DESC
    """
    with connection.cursor() as cursor:
        cursor.execute(sql, params)
        rows = _rows_to_dicts(cursor)
        return [_format_product_row(row) for row in rows]


def get_warehouse_encoder_product(warehouse_profile_id, product_id):
    """
    Retrieve a single warehouse product by validating BOTH `product_id`
    and `warehouse_profile_id`.
    """
    sql = """
        SELECT
            wp.product_id,
            wp.warehouse_profile_id,
            wp.supplier_profile_id,
            wp.warehouse_nongrainrise_supplier_contact_id,
            wp.miller_online_receiving_id,
            wp.product_code,
            wp.product_name,
            wp.product_description,
            wp.product_image,
            wp.order_date,
            wp.arrival_date,
            wp.expiry_date,
            wp.stock_quantity,
            wp.unit_cost,
            wp.shelf_location,
            wp.archive_reason,
            wp.status,
            sp.business_name AS registered_business_name,
            sp.organization_name AS registered_organization_name,
            ngsc.business_name AS external_business_name,
            ngsc.contact_person AS external_contact_person,
            rh.receiving_reference_no AS miller_receiving_reference_no
        FROM warehouse_products wp
        LEFT JOIN supplier_profiles sp
            ON sp.supplier_profile_id = wp.supplier_profile_id
        LEFT JOIN warehouse_nongrainrise_supplier_contacts ngsc
            ON ngsc.warehouse_nongrainrise_supplier_contact_id = wp.warehouse_nongrainrise_supplier_contact_id
           AND ngsc.warehouse_profile_id = wp.warehouse_profile_id
        LEFT JOIN miller_online_customer_receiving_history rh
            ON rh.receiving_id = wp.miller_online_receiving_id
           AND rh.warehouse_buyer_id = wp.warehouse_profile_id
        WHERE wp.product_id = %s
          AND wp.warehouse_profile_id = %s
        LIMIT 1
    """
    with connection.cursor() as cursor:
        cursor.execute(sql, [product_id, warehouse_profile_id])
        row = _row_to_dict(cursor)
        return _format_product_row(row)


def list_warehouse_encoder_suppliers(warehouse_profile_id):
    """
    Retrieve BOTH eligible supplier sources for the authenticated Warehouse branch:
    1. Active registered GRAINRISE Millers (`supplier_profiles` + active `users`
       with `user_role IN ('miller', 'miller_manager')`, matching Warehouse Supplier Management).
    2. Active Non-GRAINRISE external suppliers (`warehouse_nongrainrise_supplier_contacts`
       strictly scoped to `warehouse_profile_id`).

    Each record carries distinct `supplier_source` and composite `supplier_key`
    so registered Miller IDs and external supplier contact IDs never collide.
    """
    sql_registered = """
        SELECT
            sp.supplier_profile_id,
            sp.business_name,
            sp.organization_name,
            sp.official_email,
            sp.official_contact_number,
            CONCAT_WS(' ', u.first_name, NULLIF(u.middle_initial, ''), u.last_name, NULLIF(u.suffix, '')) AS owner_name
        FROM supplier_profiles sp
        INNER JOIN users u
            ON u.user_id = sp.user_id
        WHERE LOWER(TRIM(u.status)) = 'active'
          AND LOWER(TRIM(u.user_role)) IN ('miller', 'miller_manager')
        ORDER BY sp.business_name ASC, sp.supplier_profile_id ASC
    """
    sql_external = """
        SELECT
            ngsc.warehouse_nongrainrise_supplier_contact_id,
            ngsc.warehouse_profile_id,
            ngsc.business_name,
            ngsc.business_address,
            ngsc.contact_person,
            ngsc.contact_number,
            ngsc.email,
            ngsc.status
        FROM warehouse_nongrainrise_supplier_contacts ngsc
        WHERE ngsc.warehouse_profile_id = %s
          AND LOWER(TRIM(ngsc.status)) = 'active'
        ORDER BY ngsc.business_name ASC, ngsc.warehouse_nongrainrise_supplier_contact_id DESC
    """
    with connection.cursor() as cursor:
        cursor.execute(sql_registered)
        registered_rows = _rows_to_dicts(cursor)

        cursor.execute(sql_external, [warehouse_profile_id])
        external_rows = _rows_to_dicts(cursor)

    return (
        [_format_registered_miller_row(r) for r in registered_rows]
        + [_format_external_supplier_row(r) for r in external_rows]
    )

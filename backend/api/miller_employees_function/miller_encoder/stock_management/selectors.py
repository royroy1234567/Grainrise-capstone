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
    organization,
    supplier_farm,
    contact_person,
    farm_lot_name=None,
    farmer_name=None,
    farm_profile_id=None,
):
    """
    Determine supplier display name for both registered GRAINRISE farmers
    (farm_profile_id -> farm_lot_name -> farmer_name) and external farmer_contacts
    (organization -> supplier_farm -> contact_person).
    """
    if farm_profile_id is not None:
        lot = str(farm_lot_name or "").strip()
        if lot:
            return lot
        fn = str(farmer_name or "").strip()
        if fn:
            return fn
        return "Registered Farmer"

    org = str(organization or "").strip()
    if org:
        return org
    farm = str(supplier_farm or "").strip()
    if farm:
        return farm
    contact = str(contact_person or "").strip()
    if contact:
        return contact
    return ""


def _format_product_row(row):
    """Format numeric and date types for clean JSON response."""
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
            product[date_field] = str(product[date_field])
        else:
            product[date_field] = None

    is_grainrise = product.get("farm_profile_id") is not None
    product["supplier_source"] = "grainrise" if is_grainrise else "non_grainrise"
    if is_grainrise:
        product["supplier_key"] = f"farm:{product['farm_profile_id']}"
    elif product.get("farmer_contact_id") is not None:
        product["supplier_key"] = f"contact:{product['farmer_contact_id']}"
    else:
        product["supplier_key"] = ""

    product["supplier_display_name"] = _compute_supplier_display_name(
        product.get("organization"),
        product.get("supplier_farm"),
        product.get("contact_person"),
        farm_lot_name=product.get("farm_lot_name"),
        farmer_name=product.get("farmer_name"),
        farm_profile_id=product.get("farm_profile_id"),
    )
    return product


def _format_supplier_row(row):
    """Format farmer_contacts row with computed display name and composite supplier_key."""
    if not row:
        return None
    supplier = dict(row)
    fc_id = supplier.get("farmer_contact_id")
    supplier["id"] = fc_id
    supplier["farm_profile_id"] = None
    supplier["supplier_source"] = "non_grainrise"
    supplier["supplier_key"] = f"contact:{fc_id}"
    supplier["supplier_display_name"] = _compute_supplier_display_name(
        supplier.get("organization"),
        supplier.get("supplier_farm"),
        supplier.get("contact_person"),
    )
    return supplier


def _format_registered_farmer_row(row):
    """Format active registered GRAINRISE farm_profile row with composite supplier_key."""
    if not row:
        return None
    fp_id = row.get("farm_profile_id")
    farm_name = str(row.get("farm_lot_name") or "").strip() or "Registered Farmer"
    farmer_name = str(row.get("farmer_name") or "").strip()
    display = f"{farm_name} — {farmer_name}" if farmer_name else farm_name
    return {
        "id": fp_id,
        "farm_profile_id": fp_id,
        "farmer_contact_id": None,
        "supplier_source": "grainrise",
        "supplier_key": f"farm:{fp_id}",
        "farm_lot_name": farm_name,
        "farmer_name": farmer_name,
        "contact_person": farmer_name,
        "contact_number": row.get("contact_number") or "",
        "email": row.get("email") or "",
        "status": "active",
        "supplier_display_name": display,
    }


def list_encoder_products(supplier_profile_id, status_filter=None):
    """
    Retrieve products belonging strictly to the authenticated supplier_profile_id.

    Optional status_filter: 'unmilled', 'active', 'archived'.
    Joins both farmer_contacts (Non-GRAINRISE) and farm_profile/users (GRAINRISE Farmers).
    Ordered by product_id DESC.
    """
    params = [supplier_profile_id]
    status_clause = ""
    if status_filter:
        clean_status = str(status_filter).strip().lower()
        status_clause = " AND mp.status = %s"
        params.append(clean_status)

    sql = f"""
        SELECT
            mp.product_id,
            mp.supplier_profile_id,
            mp.farmer_contact_id,
            mp.farm_profile_id,
            mp.inbound_purchase_history_id,
            mp.product_code,
            mp.product_name,
            mp.product_description,
            mp.product_image,
            mp.order_date,
            mp.arrival_date,
            mp.expiry_date,
            mp.stock_quantity,
            mp.unit_cost,
            mp.shelf_location,
            mp.archive_reason,
            mp.status,
            fc.supplier_farm,
            fc.organization,
            fc.contact_person,
            fp.farm_lot_name,
            CONCAT_WS(' ', fu.first_name, NULLIF(fu.middle_initial, ''), fu.last_name, NULLIF(fu.suffix, '')) AS farmer_name
        FROM miller_products mp
        LEFT JOIN farmer_contacts fc
            ON fc.farmer_contact_id = mp.farmer_contact_id
           AND fc.supplier_profile_id = mp.supplier_profile_id
        LEFT JOIN farm_profile fp
            ON fp.farm_profile_id = mp.farm_profile_id
        LEFT JOIN users fu
            ON fu.user_id = fp.user_id
        WHERE mp.supplier_profile_id = %s{status_clause}
        ORDER BY mp.product_id DESC
    """
    with connection.cursor() as cursor:
        cursor.execute(sql, params)
        rows = _rows_to_dicts(cursor)
        return [_format_product_row(row) for row in rows]


def get_encoder_product(supplier_profile_id, product_id):
    """
    Retrieve a single product by validating BOTH product_id and supplier_profile_id.
    """
    sql = """
        SELECT
            mp.product_id,
            mp.supplier_profile_id,
            mp.farmer_contact_id,
            mp.farm_profile_id,
            mp.inbound_purchase_history_id,
            mp.product_code,
            mp.product_name,
            mp.product_description,
            mp.product_image,
            mp.order_date,
            mp.arrival_date,
            mp.expiry_date,
            mp.stock_quantity,
            mp.unit_cost,
            mp.shelf_location,
            mp.archive_reason,
            mp.status,
            fc.supplier_farm,
            fc.organization,
            fc.contact_person,
            fp.farm_lot_name,
            CONCAT_WS(' ', fu.first_name, NULLIF(fu.middle_initial, ''), fu.last_name, NULLIF(fu.suffix, '')) AS farmer_name
        FROM miller_products mp
        LEFT JOIN farmer_contacts fc
            ON fc.farmer_contact_id = mp.farmer_contact_id
           AND fc.supplier_profile_id = mp.supplier_profile_id
        LEFT JOIN farm_profile fp
            ON fp.farm_profile_id = mp.farm_profile_id
        LEFT JOIN users fu
            ON fu.user_id = fp.user_id
        WHERE mp.product_id = %s
          AND mp.supplier_profile_id = %s
        LIMIT 1
    """
    with connection.cursor() as cursor:
        cursor.execute(sql, [product_id, supplier_profile_id])
        row = _row_to_dict(cursor)
        return _format_product_row(row)


def list_encoder_suppliers(supplier_profile_id):
    """
    Retrieve BOTH:
    1. Active registered GRAINRISE Farmers (farm_profile + active farmer user)
    2. Active Non-GRAINRISE Farmer contacts (farmer_contacts scoped to supplier_profile_id)
    Each record carries distinct supplier_source and composite supplier_key so IDs never mix.
    """
    sql_registered = """
        SELECT
            fp.farm_profile_id,
            fp.farm_lot_name,
            CONCAT_WS(' ', u.first_name, NULLIF(u.middle_initial, ''), u.last_name, NULLIF(u.suffix, '')) AS farmer_name,
            u.contact_number,
            u.email
        FROM farm_profile fp
        INNER JOIN users u
            ON u.user_id = fp.user_id
        WHERE u.status = 'active'
          AND u.user_role = 'farmer'
        ORDER BY fp.farm_lot_name ASC, fp.farm_profile_id ASC
    """
    sql_contacts = """
        SELECT
            fc.farmer_contact_id,
            fc.supplier_profile_id,
            fc.supplier_farm,
            fc.organization,
            fc.contact_person,
            fc.contact_number,
            fc.email,
            fc.address,
            fc.status
        FROM farmer_contacts fc
        WHERE fc.supplier_profile_id = %s
          AND LOWER(fc.status) = 'active'
        ORDER BY fc.farmer_contact_id DESC
    """
    with connection.cursor() as cursor:
        cursor.execute(sql_registered)
        registered_rows = _rows_to_dicts(cursor)

        cursor.execute(sql_contacts, [supplier_profile_id])
        contact_rows = _rows_to_dicts(cursor)

    return (
        [_format_registered_farmer_row(r) for r in registered_rows]
        + [_format_supplier_row(r) for r in contact_rows]
    )


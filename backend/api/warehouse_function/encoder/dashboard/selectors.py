import datetime
import json
import re
from django.db import connection
from django.utils import timezone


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
    Determine supplier display name for both registered GrainRise Miller suppliers
    (supplier_profiles) and external suppliers (warehouse_nongrainrise_supplier_contacts).
    """
    if supplier_profile_id is not None:
        b_name = str(registered_business_name or "").strip()
        if b_name:
            return b_name
        org_name = str(registered_organization_name or "").strip()
        if org_name:
            return org_name
        return "Registered Miller Supplier"

    ext_name = str(external_business_name or "").strip()
    if ext_name:
        return ext_name
    ext_contact = str(external_contact_person or "").strip()
    if ext_contact:
        return ext_contact
    return "External Supplier"


def format_readable_currency(val):
    """Format monetary value for KPI card display matching Miller Encoder."""
    if val is None:
        return "₱0"
    try:
        f_val = float(val)
        if f_val >= 1_000_000:
            return f"₱{(f_val / 1_000_000):.1f}M"
        if f_val >= 10_000:
            return f"₱{f_val:,.0f}"
        if f_val % 1 == 0:
            return f"₱{int(f_val):,}"
        return f"₱{f_val:,.2f}"
    except (ValueError, TypeError):
        return f"₱{val}"


def format_readable_date(d):
    """Format date/datetime as: Abbreviated month, numeric day, four-digit year."""
    if not d:
        return ""
    if isinstance(d, datetime.datetime):
        d = d.date()
    elif isinstance(d, str):
        try:
            clean = d.split("T")[0].split(" ")[0].strip()
            d = datetime.date.fromisoformat(clean)
        except Exception:
            return str(d)
    month_names = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun",
        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ]
    return f"{month_names[d.month - 1]} {d.day}, {d.year}"


def _format_qty_kg(qty):
    try:
        f_val = float(qty or 0.0)
        return f"{int(f_val):,} kg" if f_val % 1 == 0 else f"{f_val:,.1f} kg"
    except (TypeError, ValueError):
        return "0 kg"


def _to_sort_timestamp(dt_val):
    """Normalize datetime/date/None to a sortable naive UTC-like timestamp float."""
    if dt_val is None:
        return 0.0
    if isinstance(dt_val, datetime.datetime):
        if timezone.is_aware(dt_val):
            return dt_val.timestamp()
        return timezone.make_aware(dt_val, timezone.get_current_timezone()).timestamp()
    if isinstance(dt_val, datetime.date):
        combined = datetime.datetime.combine(dt_val, datetime.time.min)
        return timezone.make_aware(combined, timezone.get_current_timezone()).timestamp()
    if isinstance(dt_val, str):
        try:
            parsed = datetime.datetime.fromisoformat(dt_val.replace("Z", "+00:00"))
            return _to_sort_timestamp(parsed)
        except Exception:
            return 0.0
    return 0.0


def _iso_or_none(val):
    if val is None:
        return None
    if hasattr(val, "isoformat"):
        return val.isoformat()
    return str(val)


def get_warehouse_branch_info(warehouse_profile_id):
    """
    Retrieve authenticated warehouse branch ownership and geographic location
    from `warehouse_profiles`.
    """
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


def get_warehouse_encoder_dashboard_kpis(warehouse_profile_id):
    """
    Compute Top KPIs for the authenticated Warehouse Encoder branch:
    1. Product Variants: distinct inventory variants from warehouse_products
    2. Inventory Value: SUM(stock_quantity * COALESCE(unit_cost, 0)) of active inventory
    3. Low Stock Products: active stock > 0 and < 200 kg
    4. Out of Stock: active stock = 0 (<= 0)
    """
    sql = """
        SELECT
            COUNT(DISTINCT TRIM(LOWER(product_name))) AS variant_count,
            COALESCE(
                SUM(
                    CASE
                        WHEN LOWER(TRIM(status)) = 'active'
                        THEN stock_quantity * COALESCE(unit_cost, 0)
                        ELSE 0
                    END
                ),
                0
            ) AS total_inventory_value,
            COUNT(
                CASE
                    WHEN LOWER(TRIM(status)) = 'active'
                     AND stock_quantity > 0
                     AND stock_quantity < 200
                    THEN 1
                END
            ) AS low_stock_count,
            COUNT(
                CASE
                    WHEN LOWER(TRIM(status)) = 'active'
                     AND stock_quantity <= 0
                    THEN 1
                END
            ) AS out_of_stock_count
        FROM warehouse_products
        WHERE warehouse_profile_id = %s
    """
    with connection.cursor() as cursor:
        cursor.execute(sql, [warehouse_profile_id])
        row = _row_to_dict(cursor)

    variant_count = int(row.get("variant_count") or 0) if row else 0
    inv_value_raw = float(row.get("total_inventory_value") or 0.0) if row else 0.0
    low_stock_count = int(row.get("low_stock_count") or 0) if row else 0
    out_of_stock_count = int(row.get("out_of_stock_count") or 0) if row else 0

    return {
        "product_variants": {
            "title": "Product Variants",
            "value": str(variant_count),
            "raw_value": variant_count,
            "footer": "Registered warehouse products",
            "tone": "neutral",
            "action_url": "/warehouse-encoder/stock",
        },
        "inventory_value": {
            "title": "Inventory Value",
            "value": format_readable_currency(inv_value_raw),
            "raw_value": round(inv_value_raw, 2),
            "footer": "Total warehouse inventory value",
            "tone": "success",
            "action_url": "/warehouse-encoder/stock",
        },
        "low_stock_products": {
            "title": "Low Stock Products",
            "value": str(low_stock_count),
            "raw_value": low_stock_count,
            "footer": "Products requiring restocking",
            "tone": "warning",
            "action_url": "/warehouse-encoder/stock?filter=low-stock",
        },
        "out_of_stock": {
            "title": "Out of Stock",
            "value": str(out_of_stock_count),
            "raw_value": out_of_stock_count,
            "footer": "Products with zero available inventory",
            "tone": "danger",
            "variant": "solid",
            "action_url": "/warehouse-encoder/stock?filter=no-stock",
        },
    }


def get_inventory_status_breakdown(warehouse_profile_id):
    """
    Inventory Status donut chart data:
    - In Stock: stock_quantity >= 200 kg
    - Low Stock: stock_quantity > 0 and < 200 kg
    - Out of Stock: stock_quantity = 0 (<= 0)
    """
    sql = """
        SELECT
            COUNT(CASE WHEN stock_quantity >= 200 THEN 1 END) AS in_stock,
            COUNT(CASE WHEN stock_quantity > 0 AND stock_quantity < 200 THEN 1 END) AS low_stock,
            COUNT(CASE WHEN stock_quantity <= 0 THEN 1 END) AS out_of_stock
        FROM warehouse_products
        WHERE warehouse_profile_id = %s
          AND LOWER(TRIM(status)) = 'active'
    """
    with connection.cursor() as cursor:
        cursor.execute(sql, [warehouse_profile_id])
        row = _row_to_dict(cursor)

    in_stock = int(row.get("in_stock") or 0) if row else 0
    low_stock = int(row.get("low_stock") or 0) if row else 0
    out_stock = int(row.get("out_of_stock") or 0) if row else 0

    return [
        {"label": "In Stock", "value": in_stock, "color": "#0F9D2A"},
        {"label": "Low Stock", "value": low_stock, "color": "#E0AC1C"},
        {"label": "Out of Stock", "value": out_stock, "color": "#E25E3E"},
    ]


def get_inventory_overview_distribution(warehouse_profile_id):
    """
    Inventory Overview bar chart:
    Active inventory stock quantities grouped by product variant.
    """
    sql = """
        SELECT
            product_name,
            COALESCE(SUM(stock_quantity), 0) AS total_qty
        FROM warehouse_products
        WHERE warehouse_profile_id = %s
          AND LOWER(TRIM(status)) = 'active'
        GROUP BY product_name
        ORDER BY total_qty DESC
        LIMIT 8
    """
    with connection.cursor() as cursor:
        cursor.execute(sql, [warehouse_profile_id])
        rows = _rows_to_dicts(cursor)

    return [
        {
            "label": r.get("product_name") or "Unknown",
            "value": round(float(r.get("total_qty") or 0.0), 1),
        }
        for r in rows
    ]


def get_low_stock_distribution(warehouse_profile_id):
    """
    Low Stock Distributions bar chart:
    Low-stock active inventory (> 0 and < 200 kg), grouped by product variant.
    """
    sql = """
        SELECT
            product_name,
            COALESCE(SUM(stock_quantity), 0) AS low_stock_qty
        FROM warehouse_products
        WHERE warehouse_profile_id = %s
          AND LOWER(TRIM(status)) = 'active'
          AND stock_quantity > 0
          AND stock_quantity < 200
        GROUP BY product_name
        ORDER BY low_stock_qty DESC
        LIMIT 8
    """
    with connection.cursor() as cursor:
        cursor.execute(sql, [warehouse_profile_id])
        rows = _rows_to_dicts(cursor)

    return [
        {
            "label": r.get("product_name") or "Unknown",
            "value": round(float(r.get("low_stock_qty") or 0.0), 1),
        }
        for r in rows
    ]


def _fetch_combined_warehouse_inbound_records(warehouse_profile_id):
    """
    Fetch actual Warehouse inbound purchase requests (`warehouse_purchase_requests`)
    and unlinked registered Miller online orders (`miller_online_customer` where
    `warehouse_buyer_id = warehouse_profile_id`), enriched with:
    - `supplier_profiles` (registered Miller suppliers)
    - `warehouse_nongrainrise_supplier_contacts` (strictly scoped to warehouse_profile_id)
    - `warehouse_inbound_date_requirements`
    - `warehouse_inbound_declined_reason`
    - `warehouse_nongrainrise_supplier_receiving_history` (latest receiving per request)
    - `miller_online_customer_receiving_history` (latest receiving per online order)
    """
    sql_purchase_requests = """
        SELECT
            'purchase_request' AS source_type,
            wpr.purchase_request_id,
            wpr.miller_online_order_id AS online_order_id,
            wpr.supplier_profile_id,
            wpr.warehouse_nongrainrise_supplier_contact_id,
            wpr.product_name,
            wpr.product_description,
            wpr.ordered_quantity,
            wpr.expected_arrival_date,
            wpr.status,
            wpr.created_at,
            wpr.updated_at,
            moc.batch_no AS online_batch_no,
            moc.status AS online_order_status,
            sp.business_name AS registered_business_name,
            sp.organization_name AS registered_organization_name,
            ngsc.business_name AS external_business_name,
            ngsc.contact_person AS external_contact_person,
            idr.target_arrival_date,
            idr.required_by_date,
            dr.reason AS declined_reason,
            COALESCE(ext_rh.receiving_reference_no, reg_rh.receiving_reference_no) AS receiving_reference_no,
            COALESCE(ext_rh.total_received, reg_rh.total_received) AS total_received,
            COALESCE(ext_rh.received_good, reg_rh.received_good) AS received_good,
            COALESCE(ext_rh.received_bad, reg_rh.received_bad) AS received_bad,
            COALESCE(ext_rh.received_at, reg_rh.received_at) AS received_at,
            TRIM(CONCAT(COALESCE(req_emp.first_name, ''), ' ', COALESCE(req_emp.last_name, ''))) AS requested_by_name
        FROM warehouse_purchase_requests wpr
        LEFT JOIN supplier_profiles sp
            ON sp.supplier_profile_id = wpr.supplier_profile_id
        LEFT JOIN warehouse_nongrainrise_supplier_contacts ngsc
            ON ngsc.warehouse_nongrainrise_supplier_contact_id = wpr.warehouse_nongrainrise_supplier_contact_id
           AND ngsc.warehouse_profile_id = wpr.warehouse_profile_id
        LEFT JOIN miller_online_customer moc
            ON moc.online_order_id = wpr.miller_online_order_id
           AND moc.warehouse_buyer_id = wpr.warehouse_profile_id
        LEFT JOIN warehouse_inbound_date_requirements idr
            ON (
                idr.purchase_request_id = wpr.purchase_request_id
                OR (wpr.miller_online_order_id IS NOT NULL AND idr.online_order_id = wpr.miller_online_order_id)
            )
           AND idr.warehouse_profile_id = wpr.warehouse_profile_id
        LEFT JOIN warehouse_inbound_declined_reason dr
            ON (
                dr.purchase_request_id = wpr.purchase_request_id
                OR (wpr.miller_online_order_id IS NOT NULL AND dr.online_order_id = wpr.miller_online_order_id)
            )
           AND dr.warehouse_profile_id = wpr.warehouse_profile_id
        LEFT JOIN warehouse_nongrainrise_supplier_receiving_history ext_rh
            ON ext_rh.receiving_id = (
                SELECT MAX(r1.receiving_id)
                FROM warehouse_nongrainrise_supplier_receiving_history r1
                WHERE r1.purchase_request_id = wpr.purchase_request_id
                  AND r1.warehouse_profile_id = wpr.warehouse_profile_id
            )
        LEFT JOIN miller_online_customer_receiving_history reg_rh
            ON reg_rh.receiving_id = (
                SELECT MAX(r2.receiving_id)
                FROM miller_online_customer_receiving_history r2
                WHERE r2.online_order_id = wpr.miller_online_order_id
                  AND r2.warehouse_buyer_id = wpr.warehouse_profile_id
            )
        LEFT JOIN warehouse_employees req_emp
            ON req_emp.warehouse_employee_id = wpr.requested_by_employee_id
           AND req_emp.warehouse_profile_id = wpr.warehouse_profile_id
        WHERE wpr.warehouse_profile_id = %s
    """

    sql_unlinked_miller_orders = """
        SELECT
            'miller_online_order' AS source_type,
            NULL AS purchase_request_id,
            moc.online_order_id,
            moc.supplier_profile_id,
            NULL AS warehouse_nongrainrise_supplier_contact_id,
            COALESCE(mp.product_name, 'Rice Supply') AS product_name,
            mp.product_description,
            moc.ordered_quantity,
            moc.expected_arrival_date,
            moc.status,
            moc.created_at,
            moc.updated_at,
            moc.batch_no AS online_batch_no,
            moc.status AS online_order_status,
            sp.business_name AS registered_business_name,
            sp.organization_name AS registered_organization_name,
            NULL AS external_business_name,
            NULL AS external_contact_person,
            idr.target_arrival_date,
            idr.required_by_date,
            dr.reason AS declined_reason,
            reg_rh.receiving_reference_no,
            reg_rh.total_received,
            reg_rh.received_good,
            reg_rh.received_bad,
            reg_rh.received_at,
            NULL AS requested_by_name
        FROM miller_online_customer moc
        LEFT JOIN supplier_profiles sp
            ON sp.supplier_profile_id = moc.supplier_profile_id
        LEFT JOIN miller_products mp
            ON mp.product_id = moc.miller_product_id
        LEFT JOIN warehouse_inbound_date_requirements idr
            ON idr.online_order_id = moc.online_order_id
           AND idr.warehouse_profile_id = moc.warehouse_buyer_id
        LEFT JOIN warehouse_inbound_declined_reason dr
            ON dr.online_order_id = moc.online_order_id
           AND dr.warehouse_profile_id = moc.warehouse_buyer_id
        LEFT JOIN miller_online_customer_receiving_history reg_rh
            ON reg_rh.receiving_id = (
                SELECT MAX(r3.receiving_id)
                FROM miller_online_customer_receiving_history r3
                WHERE r3.online_order_id = moc.online_order_id
                  AND r3.warehouse_buyer_id = moc.warehouse_buyer_id
            )
        WHERE moc.warehouse_buyer_id = %s
          AND LOWER(TRIM(COALESCE(moc.status, ''))) != 'add to cart'
          AND NOT EXISTS (
              SELECT 1
              FROM warehouse_purchase_requests wpr_link
              WHERE wpr_link.warehouse_profile_id = moc.warehouse_buyer_id
                AND wpr_link.miller_online_order_id = moc.online_order_id
          )
    """

    with connection.cursor() as cursor:
        cursor.execute(sql_purchase_requests, [warehouse_profile_id])
        pr_rows = _rows_to_dicts(cursor)

        cursor.execute(sql_unlinked_miller_orders, [warehouse_profile_id])
        moc_rows = _rows_to_dicts(cursor)

    return pr_rows + moc_rows


def _resolve_record_reference(row):
    """
    Return an authentic reference string from database columns without fabricating
    fake batch numbers.
    """
    rec_ref = str(row.get("receiving_reference_no") or "").strip()
    batch_no = str(row.get("online_batch_no") or "").strip()
    if rec_ref:
        return rec_ref
    if batch_no:
        return batch_no
    if row.get("purchase_request_id") is not None:
        return f"PR-{row['purchase_request_id']}"
    if row.get("online_order_id") is not None:
        return f"PO-{row['online_order_id']}"
    return None


def get_recent_inventory_activity(warehouse_profile_id, limit=5):
    """
    Five-record recent inventory activity timeline using actual Warehouse
    purchase requests and supplier receiving records.
    Adapts labels to Warehouse supplier workflows (registered Miller + external suppliers).
    """
    records = _fetch_combined_warehouse_inbound_records(warehouse_profile_id)

    # Sort newest activity first using actual received_at / updated_at / created_at
    records.sort(
        key=lambda r: (
            _to_sort_timestamp(r.get("received_at") or r.get("updated_at") or r.get("created_at")),
            int(r.get("purchase_request_id") or 0),
            int(r.get("online_order_id") or 0),
        ),
        reverse=True,
    )

    activity_items = []
    for r in records[:limit]:
        supplier_display = _compute_supplier_display_name(
            supplier_profile_id=r.get("supplier_profile_id"),
            registered_business_name=r.get("registered_business_name"),
            registered_organization_name=r.get("registered_organization_name"),
            external_business_name=r.get("external_business_name"),
            external_contact_person=r.get("external_contact_person"),
        )
        supplier_source = (
            "grainrise_miller"
            if r.get("supplier_profile_id") is not None
            else "external_supplier"
        )
        raw_status = str(r.get("status") or "").strip()
        status_key = raw_status.lower()

        if status_key == "received" or r.get("received_at") is not None:
            title = "Inventory Received"
            color = "#0B7A2A"
        elif status_key in ("requested", "pending"):
            title = "Purchase Request Submitted"
            color = "#E0AC1C"
        elif status_key in ("approved", "supplier_confirmed", "miller_confirmed"):
            title = "Supplier Confirmed" if "confirmed" in status_key else "Order Approved"
            color = "#0B7A2A"
        elif status_key == "ordered":
            title = "Supplier Order Placed"
            color = "#2563EB"
        elif status_key in ("in transit", "transit"):
            title = "Shipment In Transit"
            color = "#F97316"
        elif status_key == "delivered":
            title = "Order Delivered"
            color = "#0B7A2A"
        elif status_key in ("declined", "supplier_declined", "miller_declined", "rejected"):
            title = "Order Declined"
            color = "#E25E3E"
        elif status_key in ("partially_received", "partially received"):
            title = "Partially Received"
            color = "#E0AC1C"
        else:
            title = f"Order {status_key.replace('_', ' ').title()}" if status_key else "Inventory Update"
            color = "#2563EB"

        effective_qty = (
            r.get("total_received")
            if (r.get("received_at") is not None and r.get("total_received") is not None)
            else r.get("ordered_quantity")
        )
        qty_str = _format_qty_kg(effective_qty)
        ref_no = _resolve_record_reference(r)
        product_name = str(r.get("product_name") or "Rice Supply").strip()

        if ref_no:
            description = f"Ref {ref_no} ({product_name} {qty_str}) from {supplier_display} · {raw_status or 'Updated'}"
        else:
            description = f"{product_name} ({qty_str}) from {supplier_display} · {raw_status or 'Updated'}"

        event_dt = r.get("received_at") or r.get("updated_at") or r.get("created_at")
        time_display = format_readable_date(event_dt)
        record_key = (
            f"pr-{r['purchase_request_id']}"
            if r.get("purchase_request_id") is not None
            else f"mo-{r['online_order_id']}"
        )

        activity_items.append(
            {
                "id": f"act-{record_key}",
                "source_type": r.get("source_type"),
                "purchase_request_id": r.get("purchase_request_id"),
                "online_order_id": r.get("online_order_id"),
                "reference_no": ref_no,
                "batch_no": r.get("online_batch_no") or None,
                "product_name": product_name,
                "quantity_kg": round(float(effective_qty or 0.0), 2),
                "quantity_display": qty_str,
                "supplier_name": supplier_display,
                "supplier_source": supplier_source,
                "title": title,
                "description": description,
                "time": time_display,
                "activity_date": _iso_or_none(event_dt),
                "color": color,
                "status": raw_status or None,
            }
        )

    return activity_items


def get_pending_order_requests(warehouse_profile_id, limit=5):
    """
    Pending Warehouse order requests preview (top 5) and total pending count.
    Uses actual warehouse_purchase_requests and unlinked miller_online_customer
    records where status is active/pending (not received/completed/delivered/declined/cancelled).
    Never fabricates batch numbers, statuses, or supplier details.
    """
    terminal_statuses = {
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

    records = _fetch_combined_warehouse_inbound_records(warehouse_profile_id)
    pending_records = [
        r
        for r in records
        if str(r.get("status") or "").strip().lower() not in terminal_statuses
    ]

    pending_records.sort(
        key=lambda r: (
            _to_sort_timestamp(r.get("created_at")),
            int(r.get("purchase_request_id") or 0),
            int(r.get("online_order_id") or 0),
        ),
        reverse=True,
    )

    pending_count = len(pending_records)
    month_abbrevs = [
        "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
        "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
    ]

    items = []
    for r in pending_records[:limit]:
        supplier_display = _compute_supplier_display_name(
            supplier_profile_id=r.get("supplier_profile_id"),
            registered_business_name=r.get("registered_business_name"),
            registered_organization_name=r.get("registered_organization_name"),
            external_business_name=r.get("external_business_name"),
            external_contact_person=r.get("external_contact_person"),
        )
        supplier_source = (
            "grainrise_miller"
            if r.get("supplier_profile_id") is not None
            else "external_supplier"
        )
        name_parts = [p for p in supplier_display.split() if p]
        if len(name_parts) >= 2:
            initials = (name_parts[0][0] + name_parts[1][0]).upper()
        elif supplier_display:
            initials = supplier_display[:2].upper()
        else:
            initials = "WH"

        dt = r.get("created_at")
        date_str = ""
        if isinstance(dt, (datetime.datetime, datetime.date)):
            date_str = f"{month_abbrevs[dt.month - 1]} {dt.day}"

        record_key = (
            f"pr-{r['purchase_request_id']}"
            if r.get("purchase_request_id") is not None
            else f"mo-{r['online_order_id']}"
        )
        qty_val = float(r.get("ordered_quantity") or 0.0)

        items.append(
            {
                "id": f"req-{record_key}",
                "source_type": r.get("source_type"),
                "purchase_request_id": r.get("purchase_request_id"),
                "online_order_id": r.get("online_order_id"),
                "reference_no": _resolve_record_reference(r),
                "batch_no": r.get("online_batch_no") or None,
                "name": supplier_display,
                "supplier_name": supplier_display,
                "supplier_source": supplier_source,
                "supplier_contact_person": r.get("external_contact_person") or None,
                "category": r.get("product_name") or "Rice Supply",
                "product_name": r.get("product_name") or "Rice Supply",
                "product_description": r.get("product_description") or None,
                "ordered_quantity": round(qty_val, 2),
                "quantity_display": _format_qty_kg(qty_val),
                "initials": initials,
                "date": date_str,
                "created_at": _iso_or_none(r.get("created_at")),
                "created_date_display": format_readable_date(r.get("created_at")),
                "expected_arrival_date": _iso_or_none(r.get("expected_arrival_date")),
                "expected_arrival_display": format_readable_date(r.get("expected_arrival_date")),
                "target_arrival_date": _iso_or_none(r.get("target_arrival_date")),
                "target_arrival_display": format_readable_date(r.get("target_arrival_date")),
                "required_by_date": _iso_or_none(r.get("required_by_date")),
                "required_by_display": format_readable_date(r.get("required_by_date")),
                "declined_reason": r.get("declined_reason") or None,
                "requested_by_name": (r.get("requested_by_name") or "").strip() or None,
                "receiving_reference_no": r.get("receiving_reference_no") or None,
                "total_received": (
                    round(float(r["total_received"]), 2)
                    if r.get("total_received") is not None
                    else None
                ),
                "color": "#0B7A2A",
                "status": r.get("status") or None,
                "detailsLabel": "Details",
            }
        )

    return {
        "pending_count": pending_count,
        "items": items,
    }


def _is_unmilled_palay_record(row):
    """
    Determine whether an inventory record represents unmilled palay based strictly
    on actual database status or product name/description.
    """
    status_val = str(row.get("status") or "").strip().lower()
    if status_val == "unmilled":
        return True
    name_text = str(row.get("product_name") or "").lower()
    desc_text = str(row.get("product_description") or "").lower()
    if re.search(r"\b(unmilled|palay|paddy)\b", name_text) or re.search(
        r"\b(unmilled|palay|paddy)\b", desc_text
    ):
        return True
    return False


def get_warehouse_inventory_summary(warehouse_profile_id):
    """
    Detailed Warehouse branch inventory summary for feeding Gemini AI shelf health
    analysis and deterministic fallback guidance.
    Distinguishes milled rice vs unmilled palay strictly from actual records.
    """
    sql = """
        SELECT
            product_id,
            product_code,
            product_name,
            product_description,
            stock_quantity,
            unit_cost,
            expiry_date,
            status,
            shelf_location
        FROM warehouse_products
        WHERE warehouse_profile_id = %s
          AND LOWER(TRIM(status)) IN ('active', 'unmilled')
        ORDER BY stock_quantity DESC, product_id ASC
    """
    with connection.cursor() as cursor:
        cursor.execute(sql, [warehouse_profile_id])
        rows = _rows_to_dicts(cursor)

    today = timezone.localdate()
    near_expiry_cutoff = today + datetime.timedelta(days=45)

    total_stock_kg = 0.0
    milled_rows = []
    unmilled_rows = []
    in_stock_count = 0
    low_stock_count = 0
    out_of_stock_count = 0
    near_expiry_count = 0
    expired_count = 0

    for r in rows:
        qty = float(r.get("stock_quantity") or 0.0)
        total_stock_kg += qty

        if _is_unmilled_palay_record(r):
            unmilled_rows.append(r)
        else:
            milled_rows.append(r)

        if qty >= 200:
            in_stock_count += 1
        elif qty > 0:
            low_stock_count += 1
        else:
            out_of_stock_count += 1

        exp = r.get("expiry_date")
        if isinstance(exp, datetime.datetime):
            exp = exp.date()
        elif isinstance(exp, str):
            try:
                exp = datetime.date.fromisoformat(exp.split("T")[0].strip())
            except Exception:
                exp = None
        if isinstance(exp, datetime.date):
            if exp < today:
                expired_count += 1
            elif exp <= near_expiry_cutoff:
                near_expiry_count += 1

    milled_stock_kg = sum(float(r.get("stock_quantity") or 0.0) for r in milled_rows)
    unmilled_stock_kg = sum(float(r.get("stock_quantity") or 0.0) for r in unmilled_rows)
    distinct_variants = len(
        {str(r.get("product_name") or "").strip().lower() for r in rows if str(r.get("product_name") or "").strip()}
    )

    return {
        "total_stock_kg": round(total_stock_kg, 1),
        "total_product_records": len(rows),
        "total_active_variants": distinct_variants,
        "milled_count": len(milled_rows),
        "milled_stock_kg": round(milled_stock_kg, 1),
        "unmilled_count": len(unmilled_rows),
        "unmilled_stock_kg": round(unmilled_stock_kg, 1),
        "in_stock_count": in_stock_count,
        "low_stock_count": low_stock_count,
        "out_of_stock_count": out_of_stock_count,
        "near_expiry_count": near_expiry_count,
        "expired_count": expired_count,
        "products_preview": [
            {
                "product_code": r.get("product_code"),
                "product_name": r.get("product_name"),
                "stock_quantity": round(float(r.get("stock_quantity") or 0.0), 1),
                "expiry_date": str(r.get("expiry_date")) if r.get("expiry_date") else None,
                "status": r.get("status"),
                "shelf_location": r.get("shelf_location"),
                "grain_type": "unmilled_palay" if _is_unmilled_palay_record(r) else "milled_rice",
            }
            for r in rows[:12]
        ],
    }


def get_active_warehouse_cds_snapshot(warehouse_profile_id):
    """
    Retrieve the active weekly 3-month CDS climate and AI shelf health snapshot
    from `warehouse_inventory_dashboard_quick_cds_snap`.
    """
    sql = """
        SELECT
            dashboard_snap_id,
            warehouse_profile_id,
            forecast_start_month,
            forecast_end_month,
            climate_data,
            rainfall_data,
            temperature_data,
            shelf_health_risk_level,
            explanation,
            recommended_actions,
            generated_at,
            refresh_due_at,
            status
        FROM warehouse_inventory_dashboard_quick_cds_snap
        WHERE warehouse_profile_id = %s
          AND status = 'active'
        ORDER BY generated_at DESC, dashboard_snap_id DESC
        LIMIT 1
    """
    with connection.cursor() as cursor:
        cursor.execute(sql, [warehouse_profile_id])
        row = _row_to_dict(cursor)

    if not row:
        return None

    for json_col in ("climate_data", "rainfall_data", "temperature_data", "recommended_actions"):
        val = row.get(json_col)
        if isinstance(val, str):
            try:
                row[json_col] = json.loads(val)
            except Exception:
                pass

    return row

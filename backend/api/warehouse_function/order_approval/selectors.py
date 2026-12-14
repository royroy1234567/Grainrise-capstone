import datetime
import json
import re
from zoneinfo import ZoneInfo

from django.db import connection
from django.utils import timezone

PH_TZ = ZoneInfo("Asia/Manila")

# Canonical 5-status display hierarchy matching Miller Manager Order Approval
STATUS_HIERARCHY = {
    "requested": 1,
    "ordered": 2,
    "partially_received": 3,
    "received": 4,
    "declined": 5,
}

SUPPORTED_FILTER_STATUSES = set(STATUS_HIERARCHY.keys())

MONTH_SHORT_NAMES = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]
MONTH_FULL_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
]


def _rows_to_dicts(cursor):
    columns = [col[0] for col in cursor.description]
    return [dict(zip(columns, row)) for row in cursor.fetchall()]


def _row_to_dict(cursor):
    row = cursor.fetchone()
    if row is None:
        return None
    columns = [col[0] for col in cursor.description]
    return dict(zip(columns, row))


def _safe_json_loads(val):
    if val is None:
        return None
    if isinstance(val, (dict, list)):
        return val
    try:
        return json.loads(val)
    except Exception:
        return None


def _strip_html_to_plain(html_value):
    if not html_value:
        return ""
    text = re.sub(r"<br\s*/?>", "\n", str(html_value), flags=re.IGNORECASE)
    text = re.sub(r"</(p|div|li|h[1-6])>", "\n", text, flags=re.IGNORECASE)
    text = re.sub(r"<[^>]*>", "", text)
    text = text.replace("&nbsp;", " ").replace("\u00a0", " ")
    text = text.replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", '"')
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    return "\n".join(lines)


def format_readable_date(d):
    if not d:
        return None
    if isinstance(d, datetime.datetime):
        d = d.date()
    elif isinstance(d, str):
        try:
            clean = d.split("T")[0].split(" ")[0].strip()
            d = datetime.date.fromisoformat(clean)
        except Exception:
            return str(d)
    return f"{MONTH_SHORT_NAMES[d.month - 1]} {d.day}, {d.year}"


def format_readable_qty(qty):
    if qty is None:
        return None
    try:
        val = float(qty)
        if val % 1 == 0:
            return f"{int(val):,} kg"
        return f"{val:,.2f} kg"
    except (ValueError, TypeError):
        return f"{qty} kg"


def _resolve_photo_url(photo_path):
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


def parse_order_ref(order_ref):
    """
    Parse route reference into `(source_type, record_id)`:
    - Numeric string `'17'` or `'pr-17'` -> `('purchase_request', 17)`
    - `'mo-12'` -> `('miller_online_order', 12)`
    Raises ValueError on invalid reference.
    """
    raw = str(order_ref or "").strip().lower()
    if not raw:
        raise ValueError("Invalid order reference.")
    if raw.isdigit():
        val = int(raw)
        if val <= 0:
            raise ValueError("Invalid order ID.")
        return "purchase_request", val
    if raw.startswith("pr-"):
        part = raw[3:]
        if part.isdigit() and int(part) > 0:
            return "purchase_request", int(part)
    if raw.startswith("mo-"):
        part = raw[3:]
        if part.isdigit() and int(part) > 0:
            return "miller_online_order", int(part)
    raise ValueError("Invalid order reference.")


def list_manager_authorized_branches(manager_user_id):
    """
    Return all warehouse branches strictly owned by the authenticated
    Warehouse Manager (`warehouse_profiles.user_id = manager_user_id`).
    """
    sql = """
        SELECT
            warehouse_profile_id,
            business_name,
            organization_name,
            province,
            municipality,
            barangay
        FROM warehouse_profiles
        WHERE user_id = %s
        ORDER BY created_at ASC, warehouse_profile_id ASC
    """
    with connection.cursor() as cursor:
        cursor.execute(sql, [int(manager_user_id)])
        rows = _rows_to_dicts(cursor)

    return [
        {
            "warehouse_profile_id": int(r["warehouse_profile_id"]),
            "business_name": (r.get("business_name") or r.get("organization_name") or f"Branch #{r['warehouse_profile_id']}").strip(),
            "organization_name": (r.get("organization_name") or "").strip(),
            "province": (r.get("province") or "").strip(),
            "municipality": (r.get("municipality") or "").strip(),
            "barangay": (r.get("barangay") or "").strip(),
        }
        for r in rows
    ]


def resolve_authorized_branch_ids(manager_user_id, requested_branch_id=None):
    """
    Resolve authorized warehouse_profile_ids for the authenticated Manager.
    If `requested_branch_id` is supplied (and not 'all'), enforce strict
    ownership and return `[int(requested_branch_id)]` or raise PermissionError.
    """
    branches = list_manager_authorized_branches(manager_user_id)
    owned_ids = [b["warehouse_profile_id"] for b in branches]

    if not owned_ids:
        return [], branches

    if requested_branch_id is None or str(requested_branch_id).strip().lower() in ("", "all"):
        return owned_ids, branches

    try:
        req_id = int(str(requested_branch_id).strip())
    except (TypeError, ValueError):
        raise PermissionError("Invalid warehouse branch selection.")

    if req_id not in owned_ids:
        raise PermissionError("You are not authorized to access the selected warehouse branch.")

    return [req_id], branches


def _map_purchase_request_display_status(pr_status, linked_online_status, ordered_qty, total_received):
    """
    Map actual Warehouse purchase request status + linked Miller online order
    status + actual receiving totals into the 5 canonical display statuses:
    requested -> ordered -> partially_received -> received -> declined.
    """
    raw_pr = str(pr_status or "").strip().lower().replace(" ", "_")
    raw_moc = str(linked_online_status or "").strip().lower().replace(" ", "_")
    ord_q = float(ordered_qty or 0.0)
    rec_q = float(total_received or 0.0)

    if raw_pr in ("declined", "supplier_declined", "miller_declined", "rejected", "cancelled", "canceled"):
        return "declined"
    if raw_moc in ("declined", "rejected", "cancelled", "canceled"):
        return "declined"
    if raw_pr == "requested":
        return "requested"
    if raw_pr in ("received", "completed"):
        return "received"
    if raw_pr == "partially_received":
        return "partially_received"

    # Ordered / approved / in-transit / delivered — derive received state from actual receiving records
    if rec_q > 0:
        if ord_q > 0 and rec_q >= ord_q:
            return "received"
        return "partially_received"

    return "ordered"


def _map_unlinked_online_order_display_status(moc_status, ordered_qty, total_received):
    raw_moc = str(moc_status or "").strip().lower().replace(" ", "_")
    ord_q = float(ordered_qty or 0.0)
    rec_q = float(total_received or 0.0)

    if raw_moc in ("declined", "rejected", "cancelled", "canceled"):
        return "declined"
    if rec_q > 0:
        if ord_q > 0 and rec_q >= ord_q:
            return "received"
        return "partially_received"
    return "ordered"


def _to_sort_dt(dt_val):
    if dt_val is None:
        return datetime.datetime(1970, 1, 1, tzinfo=PH_TZ)
    if isinstance(dt_val, datetime.datetime):
        if timezone.is_aware(dt_val):
            return dt_val.astimezone(PH_TZ)
        return dt_val.replace(tzinfo=PH_TZ)
    if isinstance(dt_val, datetime.date):
        return datetime.datetime(dt_val.year, dt_val.month, dt_val.day, tzinfo=PH_TZ)
    return datetime.datetime(1970, 1, 1, tzinfo=PH_TZ)


def list_warehouse_manager_orders(
    manager_user_id,
    *,
    warehouse_profile_id=None,
    search=None,
    status_filter=None,
    start_date=None,
    end_date=None,
):
    """
    List actual Warehouse purchase requests and relevant unlinked Miller online
    orders across the Manager's authorized branch(es), preventing duplicate rows
    when a purchase request already references a `miller_online_order_id`.

    Sorted strictly by status hierarchy:
      requested -> ordered -> partially_received -> received -> declined
    and within each status: created_at ASC (oldest to newest).
    """
    branch_ids, branches = resolve_authorized_branch_ids(manager_user_id, warehouse_profile_id)
    if not branch_ids:
        return [], branches

    norm_status_filter = None
    if status_filter and str(status_filter).strip().lower() not in ("", "all", "status"):
        cand = str(status_filter).strip().lower().replace(" ", "_")
        if cand not in SUPPORTED_FILTER_STATUSES:
            return [], branches
        norm_status_filter = cand

    search_q = str(search or "").strip().lower()
    start_d = str(start_date or "").strip()[:10]
    end_d = str(end_date or "").strip()[:10]

    placeholders = ", ".join(["%s"] * len(branch_ids))

    sql_pr = f"""
        SELECT
            wpr.purchase_request_id,
            wpr.batch_no,
            wpr.warehouse_profile_id,
            wp.business_name AS branch_name,
            wpr.supplier_profile_id,
            wpr.warehouse_nongrainrise_supplier_contact_id,
            wpr.miller_product_id,
            wpr.miller_online_order_id,
            wpr.product_name,
            wpr.ordered_quantity,
            wpr.expected_arrival_date,
            wpr.status,
            wpr.created_at,
            moc.batch_no AS online_batch_no,
            moc.status AS linked_online_status,
            sp.business_name AS registered_business_name,
            sp.organization_name AS registered_organization_name,
            ngsc.business_name AS external_business_name,
            ngsc.contact_person AS external_contact_person,
            COALESCE(
                (
                    SELECT SUM(r_ext.total_received)
                    FROM warehouse_nongrainrise_supplier_receiving_history r_ext
                    WHERE r_ext.purchase_request_id = wpr.purchase_request_id
                      AND r_ext.warehouse_profile_id = wpr.warehouse_profile_id
                ),
                0
            ) AS ext_total_received,
            COALESCE(
                (
                    SELECT SUM(r_reg.total_received)
                    FROM miller_online_customer_receiving_history r_reg
                    WHERE wpr.miller_online_order_id IS NOT NULL
                      AND r_reg.online_order_id = wpr.miller_online_order_id
                      AND (r_reg.warehouse_buyer_id = wpr.warehouse_profile_id OR r_reg.warehouse_buyer_id IS NULL)
                ),
                0
            ) AS reg_total_received
        FROM warehouse_purchase_requests wpr
        INNER JOIN warehouse_profiles wp
            ON wp.warehouse_profile_id = wpr.warehouse_profile_id
        LEFT JOIN miller_online_customer moc
            ON moc.online_order_id = wpr.miller_online_order_id
           AND moc.warehouse_buyer_id = wpr.warehouse_profile_id
        LEFT JOIN supplier_profiles sp
            ON sp.supplier_profile_id = wpr.supplier_profile_id
        LEFT JOIN warehouse_nongrainrise_supplier_contacts ngsc
            ON ngsc.warehouse_nongrainrise_supplier_contact_id = wpr.warehouse_nongrainrise_supplier_contact_id
           AND ngsc.warehouse_profile_id = wpr.warehouse_profile_id
        WHERE wpr.warehouse_profile_id IN ({placeholders})
    """

    sql_unlinked_moc = f"""
        SELECT
            moc.online_order_id,
            moc.batch_no,
            moc.warehouse_buyer_id AS warehouse_profile_id,
            wp.business_name AS branch_name,
            moc.supplier_profile_id,
            moc.miller_product_id,
            COALESCE(mp.product_name, 'Rice Supply') AS product_name,
            moc.ordered_quantity,
            moc.expected_arrival_date,
            moc.status,
            moc.created_at,
            sp.business_name AS registered_business_name,
            sp.organization_name AS registered_organization_name,
            COALESCE(
                (
                    SELECT SUM(r_reg.total_received)
                    FROM miller_online_customer_receiving_history r_reg
                    WHERE r_reg.online_order_id = moc.online_order_id
                      AND (r_reg.warehouse_buyer_id = moc.warehouse_buyer_id OR r_reg.warehouse_buyer_id IS NULL)
                ),
                0
            ) AS reg_total_received
        FROM miller_online_customer moc
        INNER JOIN warehouse_profiles wp
            ON wp.warehouse_profile_id = moc.warehouse_buyer_id
        LEFT JOIN miller_products mp
            ON mp.product_id = moc.miller_product_id
        LEFT JOIN supplier_profiles sp
            ON sp.supplier_profile_id = moc.supplier_profile_id
        WHERE moc.warehouse_buyer_id IN ({placeholders})
          AND LOWER(TRIM(COALESCE(moc.status, ''))) != 'add to cart'
          AND NOT EXISTS (
              SELECT 1
              FROM warehouse_purchase_requests wpr_l
              WHERE wpr_l.warehouse_profile_id = moc.warehouse_buyer_id
                AND wpr_l.miller_online_order_id = moc.online_order_id
          )
    """

    with connection.cursor() as cursor:
        cursor.execute(sql_pr, list(branch_ids))
        pr_rows = _rows_to_dicts(cursor)

        cursor.execute(sql_unlinked_moc, list(branch_ids))
        moc_rows = _rows_to_dicts(cursor)

    combined = []

    for r in pr_rows:
        is_grainrise = r.get("supplier_profile_id") is not None
        supplier_display = _compute_supplier_display_name(
            supplier_profile_id=r.get("supplier_profile_id"),
            registered_business_name=r.get("registered_business_name"),
            registered_organization_name=r.get("registered_organization_name"),
            external_business_name=r.get("external_business_name"),
            external_contact_person=r.get("external_contact_person"),
        )
        total_rec = float(r.get("reg_total_received") or 0.0) if is_grainrise else float(r.get("ext_total_received") or 0.0)
        display_status = _map_purchase_request_display_status(
            r.get("status"),
            r.get("linked_online_status"),
            r.get("ordered_quantity"),
            total_rec,
        )
        batch_no = (
            str(r.get("batch_no") or "").strip()
            or str(r.get("online_batch_no") or "").strip()
            or f"PR-{r['purchase_request_id']}"
        )
        created_at_dt = r.get("created_at")
        date_iso = created_at_dt.strftime("%Y-%m-%d") if hasattr(created_at_dt, "strftime") else ""
        raw_qty = float(r.get("ordered_quantity") or 0.0)

        combined.append(
            {
                "id": str(r["purchase_request_id"]),
                "order_ref": str(r["purchase_request_id"]),
                "source_type": "purchase_request",
                "purchase_request_id": int(r["purchase_request_id"]),
                "online_order_id": int(r["miller_online_order_id"]) if r.get("miller_online_order_id") is not None else None,
                "warehouse_profile_id": int(r["warehouse_profile_id"]),
                "branch_name": (r.get("branch_name") or "").strip(),
                "supplier_source": "grainrise" if is_grainrise else "non_grainrise",
                "supplier_profile_id": int(r["supplier_profile_id"]) if r.get("supplier_profile_id") is not None else None,
                "warehouse_nongrainrise_supplier_contact_id": (
                    int(r["warehouse_nongrainrise_supplier_contact_id"])
                    if r.get("warehouse_nongrainrise_supplier_contact_id") is not None
                    else None
                ),
                "variant": str(r.get("product_name") or "").strip(),
                "batch": batch_no,
                "batch_no": batch_no,
                "supplier": supplier_display,
                "status": display_status,
                "raw_status": str(r.get("status") or "").strip(),
                "linked_online_status": str(r.get("linked_online_status") or "").strip() or None,
                "qty": format_readable_qty(raw_qty),
                "ordered_quantity": round(raw_qty, 2),
                "orderDate": format_readable_date(created_at_dt) or "",
                "isoDate": date_iso,
                "created_at": created_at_dt.isoformat() if hasattr(created_at_dt, "isoformat") else None,
                "_sort_dt": _to_sort_dt(created_at_dt),
                "_sort_id": int(r["purchase_request_id"]),
            }
        )

    for r in moc_rows:
        supplier_display = _compute_supplier_display_name(
            supplier_profile_id=r.get("supplier_profile_id"),
            registered_business_name=r.get("registered_business_name"),
            registered_organization_name=r.get("registered_organization_name"),
        )
        display_status = _map_unlinked_online_order_display_status(
            r.get("status"),
            r.get("ordered_quantity"),
            r.get("reg_total_received"),
        )
        batch_no = str(r.get("batch_no") or "").strip() or f"PO-{r['online_order_id']}"
        created_at_dt = r.get("created_at")
        date_iso = created_at_dt.strftime("%Y-%m-%d") if hasattr(created_at_dt, "strftime") else ""
        raw_qty = float(r.get("ordered_quantity") or 0.0)

        combined.append(
            {
                "id": f"mo-{r['online_order_id']}",
                "order_ref": f"mo-{r['online_order_id']}",
                "source_type": "miller_online_order",
                "purchase_request_id": None,
                "online_order_id": int(r["online_order_id"]),
                "warehouse_profile_id": int(r["warehouse_profile_id"]),
                "branch_name": (r.get("branch_name") or "").strip(),
                "supplier_source": "grainrise",
                "supplier_profile_id": int(r["supplier_profile_id"]) if r.get("supplier_profile_id") is not None else None,
                "warehouse_nongrainrise_supplier_contact_id": None,
                "variant": str(r.get("product_name") or "").strip(),
                "batch": batch_no,
                "batch_no": batch_no,
                "supplier": supplier_display,
                "status": display_status,
                "raw_status": str(r.get("status") or "").strip(),
                "linked_online_status": str(r.get("status") or "").strip() or None,
                "qty": format_readable_qty(raw_qty),
                "ordered_quantity": round(raw_qty, 2),
                "orderDate": format_readable_date(created_at_dt) or "",
                "isoDate": date_iso,
                "created_at": created_at_dt.isoformat() if hasattr(created_at_dt, "isoformat") else None,
                "_sort_dt": _to_sort_dt(created_at_dt),
                "_sort_id": int(r["online_order_id"]),
            }
        )

    # Apply filters
    filtered = []
    for item in combined:
        if norm_status_filter and item["status"] != norm_status_filter:
            continue
        if search_q:
            haystack = f"{item['variant']} {item['batch_no']} {item['supplier']}".lower()
            if search_q not in haystack:
                continue
        if start_d and item["isoDate"] and item["isoDate"] < start_d:
            continue
        if end_d and item["isoDate"] and item["isoDate"] > end_d:
            continue
        filtered.append(item)

    # Sort strictly by status hierarchy, then created_at ASC within each status
    filtered.sort(
        key=lambda x: (
            STATUS_HIERARCHY.get(x["status"], 99),
            x["_sort_dt"],
            x["_sort_id"],
        )
    )

    for item in filtered:
        item.pop("_sort_dt", None)
        item.pop("_sort_id", None)

    return filtered, branches


def _get_warehouse_historical_demand_as_of(warehouse_profile_id, product_ids, reference_dt=None):
    """
    Retrieve actual historical sales for the 12 months ending at `reference_dt`
    (the original forecast generation period, or current PH date if unavailable)
    from `warehouse_ftf_sales` and delivered `warehouse_online_customer`.
    Excludes zero-sales months; never fabricates values.
    """
    clean_ids = sorted({int(pid) for pid in (product_ids or []) if pid is not None})
    if not clean_ids:
        return []

    if isinstance(reference_dt, datetime.datetime):
        ref_date = reference_dt.date()
    elif isinstance(reference_dt, datetime.date):
        ref_date = reference_dt
    else:
        ref_date = timezone.localtime(timezone.now(), PH_TZ).date()

    # Window: 12 calendar months inclusive ending at ref_date's month
    start_year = ref_date.year
    start_month = ref_date.month - 11
    while start_month <= 0:
        start_month += 12
        start_year -= 1
    window_start = f"{start_year:04d}-{start_month:02d}-01 00:00:00"

    end_year = ref_date.year + (1 if ref_date.month == 12 else 0)
    end_month = 1 if ref_date.month == 12 else ref_date.month + 1
    window_end = f"{end_year:04d}-{end_month:02d}-01 00:00:00"

    placeholders = ", ".join(["%s"] * len(clean_ids))
    month_totals = {}

    sql_ftf = f"""
        SELECT YEAR(created_at) AS yr, MONTH(created_at) AS mo, COALESCE(SUM(quantity_sold), 0) AS total_qty
        FROM warehouse_ftf_sales
        WHERE warehouse_profile_id = %s
          AND warehouse_product_id IN ({placeholders})
          AND created_at >= %s
          AND created_at < %s
        GROUP BY YEAR(created_at), MONTH(created_at)
    """
    sql_online = f"""
        SELECT YEAR(created_at) AS yr, MONTH(created_at) AS mo, COALESCE(SUM(ordered_quantity), 0) AS total_qty
        FROM warehouse_online_customer
        WHERE warehouse_profile_id = %s
          AND warehouse_product_id IN ({placeholders})
          AND LOWER(TRIM(status)) = 'delivered'
          AND created_at >= %s
          AND created_at < %s
        GROUP BY YEAR(created_at), MONTH(created_at)
    """
    params = [int(warehouse_profile_id), *clean_ids, window_start, window_end]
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

    results = []
    for (yr, mo) in sorted(month_totals.keys()):
        total_sold = round(month_totals[(yr, mo)], 2)
        if total_sold <= 0:
            continue
        results.append(
            {
                "month_key": f"{yr:04d}-{mo:02d}",
                "month": f"{MONTH_SHORT_NAMES[mo - 1]} {yr}",
                "short_label": MONTH_SHORT_NAMES[mo - 1],
                "total_sold": total_sold,
            }
        )
    return results


def _get_warehouse_month_sales(warehouse_profile_id, product_ids, year, month):
    clean_ids = sorted({int(pid) for pid in (product_ids or []) if pid is not None})
    if not clean_ids:
        return 0.0

    start_str = f"{int(year):04d}-{int(month):02d}-01 00:00:00"
    end_year = int(year) + (1 if int(month) == 12 else 0)
    end_month = 1 if int(month) == 12 else int(month) + 1
    end_str = f"{end_year:04d}-{end_month:02d}-01 00:00:00"

    placeholders = ", ".join(["%s"] * len(clean_ids))
    params = [int(warehouse_profile_id), *clean_ids, start_str, end_str]
    total = 0.0
    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT COALESCE(SUM(quantity_sold), 0)
            FROM warehouse_ftf_sales
            WHERE warehouse_profile_id = %s
              AND warehouse_product_id IN ({placeholders})
              AND created_at >= %s
              AND created_at < %s
            """,
            params,
        )
        total += float(cursor.fetchone()[0] or 0.0)

        cursor.execute(
            f"""
            SELECT COALESCE(SUM(ordered_quantity), 0)
            FROM warehouse_online_customer
            WHERE warehouse_profile_id = %s
              AND warehouse_product_id IN ({placeholders})
              AND LOWER(TRIM(status)) = 'delivered'
              AND created_at >= %s
              AND created_at < %s
            """,
            params,
        )
        total += float(cursor.fetchone()[0] or 0.0)
    return round(total, 2)


def _fetch_receiving_summary(
    *,
    warehouse_profile_id,
    is_grainrise,
    purchase_request_id=None,
    online_order_id=None,
):
    """
    Retrieve ALL associated receiving records (never LIMIT 1) and payment details
    without double-counting rows.

    - Registered GRAINRISE Miller: `miller_online_customer_receiving_history`
      + `warehouse_finance_payables_payment_references` (1:0..1 via `miller_receiving_id`)
      + `miller_online_orders_payment` (via `fpay.miller_online_payment_id`).
    - Non-GRAINRISE External Supplier: `warehouse_nongrainrise_supplier_receiving_history`
      + `warehouse_finance_payables_payment_references` (1:0..1 via `nongrainrise_receiving_id`).
    """
    rec_rows = []
    if is_grainrise and online_order_id is not None:
        sql_reg = """
            SELECT
                rh.receiving_id,
                rh.receiving_reference_no,
                rh.total_received,
                rh.received_good,
                rh.received_bad,
                rh.payables,
                rh.status AS rh_status,
                rh.received_at,
                fpay.payable_reference_id,
                fpay.paid_at,
                fpay.payment_method,
                fpay.payment_reference_id,
                moop.status AS miller_payment_status,
                TRIM(CONCAT_WS(' ', NULLIF(TRIM(req_emp.first_name), ''), NULLIF(TRIM(req_emp.last_name), ''))) AS received_by_name,
                TRIM(CONCAT_WS(' ', NULLIF(TRIM(paid_emp.first_name), ''), NULLIF(TRIM(paid_emp.last_name), ''))) AS paid_by_name
            FROM miller_online_customer_receiving_history rh
            LEFT JOIN warehouse_finance_payables_payment_references fpay
                ON fpay.miller_receiving_id = rh.receiving_id
               AND fpay.warehouse_profile_id = %s
            LEFT JOIN miller_online_orders_payment moop
                ON moop.cod_id = fpay.miller_online_payment_id
            LEFT JOIN warehouse_employees req_emp
                ON req_emp.warehouse_employee_id = fpay.requested_by_employee_id
            LEFT JOIN warehouse_employees paid_emp
                ON paid_emp.warehouse_employee_id = fpay.paid_by_employee_id
            WHERE rh.online_order_id = %s
              AND (rh.warehouse_buyer_id = %s OR rh.warehouse_buyer_id IS NULL)
            ORDER BY rh.receiving_id ASC
        """
        with connection.cursor() as cursor:
            cursor.execute(sql_reg, [int(warehouse_profile_id), int(online_order_id), int(warehouse_profile_id)])
            rec_rows = _rows_to_dicts(cursor)

    elif (not is_grainrise) and purchase_request_id is not None:
        sql_ext = """
            SELECT
                rh.receiving_id,
                rh.receiving_reference_no,
                rh.total_received,
                rh.received_good,
                rh.received_bad,
                rh.total_price AS payables,
                rh.status AS rh_status,
                rh.received_at,
                fpay.payable_reference_id,
                fpay.paid_at,
                fpay.payment_method,
                fpay.payment_reference_id,
                NULL AS miller_payment_status,
                TRIM(CONCAT_WS(' ', NULLIF(TRIM(rec_emp.first_name), ''), NULLIF(TRIM(rec_emp.last_name), ''))) AS received_by_name,
                TRIM(CONCAT_WS(' ', NULLIF(TRIM(paid_emp.first_name), ''), NULLIF(TRIM(paid_emp.last_name), ''))) AS paid_by_name
            FROM warehouse_nongrainrise_supplier_receiving_history rh
            LEFT JOIN warehouse_finance_payables_payment_references fpay
                ON fpay.nongrainrise_receiving_id = rh.receiving_id
               AND fpay.warehouse_profile_id = rh.warehouse_profile_id
            LEFT JOIN warehouse_employees rec_emp
                ON rec_emp.warehouse_employee_id = COALESCE(rh.received_by_employee_id, fpay.requested_by_employee_id)
            LEFT JOIN warehouse_employees paid_emp
                ON paid_emp.warehouse_employee_id = COALESCE(fpay.paid_by_employee_id, rh.paid_by_employee_id)
            WHERE rh.purchase_request_id = %s
              AND rh.warehouse_profile_id = %s
            ORDER BY rh.receiving_id ASC
        """
        with connection.cursor() as cursor:
            cursor.execute(sql_ext, [int(purchase_request_id), int(warehouse_profile_id)])
            rec_rows = _rows_to_dicts(cursor)

    total_received_sum = round(sum(float(r.get("total_received") or 0.0) for r in rec_rows), 2)
    total_good_sum = round(sum(float(r.get("received_good") or 0.0) for r in rec_rows), 2)
    total_bad_sum = round(sum(float(r.get("received_bad") or 0.0) for r in rec_rows), 2)

    paid_count = 0
    partial_paid_found = False
    request_to_pay_found = False
    unpaid_found = False
    paid_by_names = []

    records_list = []
    for r in rec_rows:
        rh_st = str(r.get("rh_status") or "").strip().lower()
        moop_st = str(r.get("miller_payment_status") or "").strip().lower()
        is_row_paid = (r.get("paid_at") is not None) or (rh_st == "paid") or (moop_st == "paid")

        if is_row_paid:
            paid_count += 1
        elif rh_st == "partially_paid":
            partial_paid_found = True
        elif rh_st == "request_to_pay":
            request_to_pay_found = True
        elif rh_st == "unpaid":
            unpaid_found = True

        payer = (r.get("paid_by_name") or "").strip()
        if payer and payer not in paid_by_names:
            paid_by_names.append(payer)

        rec_name = (r.get("received_by_name") or "").strip() or "Not Specified"
        good_val = round(float(r.get("received_good") or 0.0), 2)
        bad_val = round(float(r.get("received_bad") or 0.0), 2)

        records_list.append(
            {
                "receiving_id": int(r["receiving_id"]),
                "reference_no": str(r.get("receiving_reference_no") or "").strip() or f"REC-{r['receiving_id']}",
                "good": format_readable_qty(good_val),
                "good_raw": good_val,
                "bad": format_readable_qty(bad_val),
                "bad_raw": bad_val,
                "received_by": rec_name,
                "received_at": format_readable_date(r.get("received_at")),
            }
        )

    if not rec_rows:
        payment_status = "Pending"
    elif paid_count == len(rec_rows):
        payment_status = "Paid"
    elif paid_count > 0 or partial_paid_found:
        payment_status = "Partially Paid"
    elif request_to_pay_found:
        payment_status = "Request to Pay"
    elif unpaid_found:
        payment_status = "Unpaid"
    else:
        payment_status = "Pending"

    if paid_by_names:
        paid_by_display = ", ".join(paid_by_names)
    elif payment_status == "Paid":
        paid_by_display = "Finance Recorded"
    else:
        paid_by_display = "Pending"

    return {
        "total_received": format_readable_qty(total_received_sum),
        "total_received_raw": total_received_sum,
        "total_good": format_readable_qty(total_good_sum),
        "total_good_raw": total_good_sum,
        "total_bad": format_readable_qty(total_bad_sum),
        "total_bad_raw": total_bad_sum,
        "payment_status": payment_status,
        "paid_by": paid_by_display,
        "records_count": len(records_list),
        "records": records_list,
    }


def _resolve_miller_availability_summary(supplier_profile_id, product_name, linked_miller_product_id=None):
    """
    Read-only FEFO availability summary for registered GRAINRISE Millers so
    Edit Mode & View Details can report available upstream stock without
    introducing an extra dropdown.
    """
    if not supplier_profile_id or not product_name:
        return None

    today = timezone.localtime(timezone.now(), PH_TZ).date()
    norm_name = " ".join(str(product_name).strip().lower().split())

    sql = """
        SELECT product_id, product_code, product_name, stock_quantity, unit_cost, expiry_date, status
        FROM miller_products
        WHERE supplier_profile_id = %s
          AND LOWER(TRIM(status)) = 'active'
          AND LOWER(TRIM(product_name)) = %s
          AND (expiry_date IS NULL OR expiry_date >= %s)
          AND stock_quantity > 0
        ORDER BY
          CASE WHEN expiry_date IS NULL THEN 1 ELSE 0 END ASC,
          expiry_date ASC,
          product_id ASC
    """
    with connection.cursor() as cursor:
        cursor.execute(sql, [int(supplier_profile_id), norm_name, today])
        rows = _rows_to_dicts(cursor)

    if not rows:
        return {
            "available_single_batch_max_kg": 0.0,
            "total_available_kg": 0.0,
            "batch_count": 0,
            "has_exact_match": False,
        }

    stocks = [float(r.get("stock_quantity") or 0.0) for r in rows]
    return {
        "available_single_batch_max_kg": round(max(stocks), 2),
        "total_available_kg": round(sum(stocks), 2),
        "batch_count": len(rows),
        "has_exact_match": True,
    }


def get_warehouse_manager_order_detail(manager_user_id, order_ref):
    """
    Retrieve comprehensive Order Approval details strictly scoped to branches
    owned by `manager_user_id`. NEVER invokes Gemini or Copernicus CDS.
    """
    branch_ids, _branches = resolve_authorized_branch_ids(manager_user_id)
    if not branch_ids:
        return None

    try:
        source_type, record_id = parse_order_ref(order_ref)
    except ValueError:
        return None

    placeholders = ", ".join(["%s"] * len(branch_ids))

    if source_type == "purchase_request":
        sql = f"""
            SELECT
                wpr.purchase_request_id,
                wpr.batch_no,
                wpr.warehouse_profile_id,
                wp.business_name AS branch_name,
                wpr.requested_by_employee_id,
                wpr.supplier_profile_id,
                wpr.warehouse_nongrainrise_supplier_contact_id,
                wpr.miller_product_id,
                wpr.miller_online_order_id,
                wpr.product_name,
                wpr.product_description,
                wpr.product_photo,
                wpr.ordered_quantity,
                wpr.expected_arrival_date,
                wpr.status,
                wpr.created_at,
                wpr.updated_at,
                moc.batch_no AS online_batch_no,
                moc.status AS linked_online_status,
                moc.total_price AS linked_online_total_price,
                sp.business_name AS registered_business_name,
                sp.organization_name AS registered_organization_name,
                sp.official_contact_number AS registered_contact_number,
                sp.official_email AS registered_email,
                ngsc.business_name AS external_business_name,
                ngsc.contact_person AS external_contact_person,
                ngsc.contact_number AS external_contact_number,
                ngsc.email AS external_email,
                idr.target_arrival_date,
                idr.required_by_date,
                idr.set_by_employee_id,
                idr.adjusted_by_user_id,
                TRIM(CONCAT_WS(' ', NULLIF(TRIM(emp_req.first_name), ''), NULLIF(TRIM(emp_req.last_name), ''))) AS requested_by_name
            FROM warehouse_purchase_requests wpr
            INNER JOIN warehouse_profiles wp
                ON wp.warehouse_profile_id = wpr.warehouse_profile_id
            LEFT JOIN miller_online_customer moc
                ON moc.online_order_id = wpr.miller_online_order_id
               AND moc.warehouse_buyer_id = wpr.warehouse_profile_id
            LEFT JOIN supplier_profiles sp
                ON sp.supplier_profile_id = wpr.supplier_profile_id
            LEFT JOIN warehouse_nongrainrise_supplier_contacts ngsc
                ON ngsc.warehouse_nongrainrise_supplier_contact_id = wpr.warehouse_nongrainrise_supplier_contact_id
               AND ngsc.warehouse_profile_id = wpr.warehouse_profile_id
            LEFT JOIN warehouse_inbound_date_requirements idr
                ON (
                    idr.purchase_request_id = wpr.purchase_request_id
                    OR (wpr.miller_online_order_id IS NOT NULL AND idr.online_order_id = wpr.miller_online_order_id)
                )
               AND idr.warehouse_profile_id = wpr.warehouse_profile_id
            LEFT JOIN warehouse_employees emp_req
                ON emp_req.warehouse_employee_id = COALESCE(idr.set_by_employee_id, wpr.requested_by_employee_id)
            WHERE wpr.purchase_request_id = %s
              AND wpr.warehouse_profile_id IN ({placeholders})
            LIMIT 1
        """
        with connection.cursor() as cursor:
            cursor.execute(sql, [record_id, *branch_ids])
            row = _row_to_dict(cursor)

        if not row:
            return None

        is_grainrise = row.get("supplier_profile_id") is not None
        wh_profile_id = int(row["warehouse_profile_id"])
        pr_id = int(row["purchase_request_id"])
        linked_online_id = int(row["miller_online_order_id"]) if row.get("miller_online_order_id") is not None else None

        receiving_summary = _fetch_receiving_summary(
            warehouse_profile_id=wh_profile_id,
            is_grainrise=is_grainrise,
            purchase_request_id=pr_id,
            online_order_id=linked_online_id,
        )
        display_status = _map_purchase_request_display_status(
            row.get("status"),
            row.get("linked_online_status"),
            row.get("ordered_quantity"),
            receiving_summary["total_received_raw"],
        )

        supplier_display = _compute_supplier_display_name(
            supplier_profile_id=row.get("supplier_profile_id"),
            registered_business_name=row.get("registered_business_name"),
            registered_organization_name=row.get("registered_organization_name"),
            external_business_name=row.get("external_business_name"),
            external_contact_person=row.get("external_contact_person"),
        )
        contact_number = (
            str(row.get("registered_contact_number") or "").strip()
            if is_grainrise
            else str(row.get("external_contact_number") or "").strip()
        ) or None
        email = (
            str(row.get("registered_email") or "").strip()
            if is_grainrise
            else str(row.get("external_email") or "").strip()
        ) or None

        batch_no = (
            str(row.get("batch_no") or "").strip()
            or str(row.get("online_batch_no") or "").strip()
            or f"PR-{pr_id}"
        )
        raw_qty = round(float(row.get("ordered_quantity") or 0.0), 2)
        requested_by = (row.get("requested_by_name") or "").strip() or "Not Specified"
        plain_desc = _strip_html_to_plain(row.get("product_description"))

        detail = {
            "id": str(pr_id),
            "order_ref": str(pr_id),
            "source_type": "purchase_request",
            "purchase_request_id": pr_id,
            "online_order_id": linked_online_id,
            "warehouse_profile_id": wh_profile_id,
            "branch_name": (row.get("branch_name") or "").strip(),
            "supplier_profile_id": int(row["supplier_profile_id"]) if row.get("supplier_profile_id") is not None else None,
            "warehouse_nongrainrise_supplier_contact_id": (
                int(row["warehouse_nongrainrise_supplier_contact_id"])
                if row.get("warehouse_nongrainrise_supplier_contact_id") is not None
                else None
            ),
            "supplier_source": "grainrise" if is_grainrise else "non_grainrise",
            "supplier_source_label": "GRAINRISE Miller" if is_grainrise else "Non-GRAINRISE",
            "supplier": supplier_display,
            "supplier_name": supplier_display,
            "supplier_contact_number": contact_number,
            "supplier_email": email,
            "batch_no": batch_no,
            "variant": str(row.get("product_name") or "").strip(),
            "product_name": str(row.get("product_name") or "").strip(),
            "product_description": plain_desc,
            "product_photo": row.get("product_photo"),
            "product_photo_url": _resolve_photo_url(row.get("product_photo")),
            "ordered_quantity": raw_qty,
            "ordered_quantity_formatted": format_readable_qty(raw_qty),
            "expected_arrival_date": str(row.get("expected_arrival_date"))[:10] if row.get("expected_arrival_date") else "",
            "expected_arrival_date_formatted": format_readable_date(row.get("expected_arrival_date")) or "—",
            "target_arrival_date": str(row.get("target_arrival_date"))[:10] if row.get("target_arrival_date") else "",
            "target_arrival_date_formatted": format_readable_date(row.get("target_arrival_date")) or "—",
            "required_by_date": str(row.get("required_by_date"))[:10] if row.get("required_by_date") else "",
            "required_by_date_formatted": format_readable_date(row.get("required_by_date")) or "—",
            "requested_by": requested_by,
            "status": display_status,
            "raw_status": str(row.get("status") or "").strip(),
            "linked_online_order": (
                {
                    "online_order_id": linked_online_id,
                    "batch_no": str(row.get("online_batch_no") or "").strip() or batch_no,
                    "status": str(row.get("linked_online_status") or "").strip() or "Ordered",
                    "total_price": round(float(row["linked_online_total_price"]), 2)
                    if row.get("linked_online_total_price") is not None
                    else None,
                }
                if linked_online_id is not None
                else None
            ),
            "created_at": row["created_at"].isoformat() if hasattr(row.get("created_at"), "isoformat") else None,
            "created_at_formatted": format_readable_date(row.get("created_at")) or "—",
            "historical_demand": [],
            "current_month_sales": 0.0,
            "forecast_support": None,
            "procurement_receiving": None,
            "declined_reason": None,
            "declined_at": None,
            "can_manage": display_status == "requested",
        }

        if display_status == "declined":
            with connection.cursor() as cursor:
                cursor.execute(
                    """
                    SELECT reason, created_at
                    FROM warehouse_inbound_declined_reason
                    WHERE (
                        purchase_request_id = %s
                        OR (%s IS NOT NULL AND online_order_id = %s)
                    )
                      AND warehouse_profile_id = %s
                    ORDER BY inbound_rejection_id DESC
                    LIMIT 1
                    """,
                    [pr_id, linked_online_id, linked_online_id, wh_profile_id],
                )
                dec_row = _row_to_dict(cursor)
            detail["declined_reason"] = (dec_row.get("reason") if dec_row else None) or "No reason provided."
            detail["declined_at"] = format_readable_date(dec_row.get("created_at")) if dec_row else None

        elif display_status in ("partially_received", "received"):
            detail["procurement_receiving"] = receiving_summary

        elif display_status == "requested":
            if is_grainrise:
                detail["miller_availability"] = _resolve_miller_availability_summary(
                    row.get("supplier_profile_id"),
                    row.get("product_name"),
                    row.get("miller_product_id"),
                )

            with connection.cursor() as cursor:
                cursor.execute(
                    """
                    SELECT
                        forecast_support_id,
                        warehouse_product_id,
                        miller_product_id,
                        forecast_month,
                        recommended_quantity,
                        baseline_forecast_quantity,
                        climate_snapshot,
                        sales_competition_snapshot,
                        supply_competition_snapshot,
                        importation_snapshot,
                        forecast_series,
                        explanation,
                        generated_at
                    FROM warehouse_demand_forecasting_support_from_request_orders
                    WHERE purchase_request_id = %s
                      AND warehouse_profile_id = %s
                    LIMIT 1
                    """,
                    [pr_id, wh_profile_id],
                )
                fc_row = _row_to_dict(cursor)

            if fc_row:
                fc_series = _safe_json_loads(fc_row.get("forecast_series")) or {}
                climate_snap = _safe_json_loads(fc_row.get("climate_snapshot"))

                # Resolve matching warehouse_products IDs for original product + supplier pair
                matching_wh_pids = []
                prod_norm = str(row.get("product_name") or "").strip().lower()
                with connection.cursor() as cursor:
                    if is_grainrise:
                        cursor.execute(
                            """
                            SELECT product_id
                            FROM warehouse_products
                            WHERE warehouse_profile_id = %s
                              AND LOWER(TRIM(product_name)) = %s
                              AND supplier_profile_id = %s
                            """,
                            [wh_profile_id, prod_norm, row.get("supplier_profile_id")],
                        )
                    else:
                        cursor.execute(
                            """
                            SELECT product_id
                            FROM warehouse_products
                            WHERE warehouse_profile_id = %s
                              AND LOWER(TRIM(product_name)) = %s
                              AND warehouse_nongrainrise_supplier_contact_id = %s
                            """,
                            [wh_profile_id, prod_norm, row.get("warehouse_nongrainrise_supplier_contact_id")],
                        )
                    matching_wh_pids = [int(r_pid[0]) for r_pid in cursor.fetchall()]

                if fc_row.get("warehouse_product_id") and int(fc_row["warehouse_product_id"]) not in matching_wh_pids:
                    matching_wh_pids.append(int(fc_row["warehouse_product_id"]))

                # Use saved historical series if present, else query real sales for original forecast period
                saved_hist = fc_series.get("historical_demand") if isinstance(fc_series, dict) else None
                if isinstance(saved_hist, list) and len(saved_hist) > 0:
                    historical_demand = saved_hist
                else:
                    ref_dt = fc_row.get("generated_at") or row.get("created_at")
                    historical_demand = _get_warehouse_historical_demand_as_of(
                        wh_profile_id, matching_wh_pids, reference_dt=ref_dt
                    )

                # Derive original saved month labels & actual/forecasted values
                fc_month_val = fc_row.get("forecast_month")
                if isinstance(fc_month_val, datetime.datetime):
                    fc_month_date = fc_month_val.date()
                elif isinstance(fc_month_val, datetime.date):
                    fc_month_date = fc_month_val
                else:
                    fc_month_date = None

                saved_curr_obj = fc_series.get("current_month") if isinstance(fc_series, dict) else None
                saved_next_obj = fc_series.get("next_month") if isinstance(fc_series, dict) else None

                if isinstance(saved_curr_obj, dict) and saved_curr_obj.get("month"):
                    current_month_label = str(saved_curr_obj["month"])
                    current_actual_sales = round(float(saved_curr_obj.get("actual_sales_kg") or 0.0), 2)
                elif fc_month_date:
                    prev_m = 12 if fc_month_date.month == 1 else fc_month_date.month - 1
                    prev_y = fc_month_date.year - 1 if fc_month_date.month == 1 else fc_month_date.year
                    current_month_label = f"{MONTH_FULL_NAMES[prev_m - 1]} {prev_y}"
                    current_actual_sales = _get_warehouse_month_sales(wh_profile_id, matching_wh_pids, prev_y, prev_m)
                else:
                    current_month_label = None
                    current_actual_sales = 0.0

                if isinstance(saved_next_obj, dict) and saved_next_obj.get("month"):
                    next_month_label = str(saved_next_obj["month"])
                elif fc_month_date:
                    next_month_label = f"{MONTH_FULL_NAMES[fc_month_date.month - 1]} {fc_month_date.year}"
                else:
                    next_month_label = None

                rec_qty = round(float(fc_row["recommended_quantity"]), 2) if fc_row.get("recommended_quantity") is not None else None
                base_qty = round(float(fc_row["baseline_forecast_quantity"]), 2) if fc_row.get("baseline_forecast_quantity") is not None else None
                next_month_forecast_demand = (
                    round(float(saved_next_obj["forecasted_demand_kg"]), 2)
                    if isinstance(saved_next_obj, dict) and saved_next_obj.get("forecasted_demand_kg") is not None
                    else (base_qty if base_qty is not None else rec_qty)
                )

                detail["historical_demand"] = historical_demand
                detail["current_month_sales"] = current_actual_sales
                detail["forecast_support"] = {
                    "forecast_support_id": int(fc_row["forecast_support_id"]),
                    "forecast_month": str(fc_row["forecast_month"])[:10] if fc_row.get("forecast_month") else "",
                    "current_month_label": current_month_label,
                    "next_month_label": next_month_label,
                    "recommended_quantity": rec_qty,
                    "recommended_quantity_formatted": format_readable_qty(rec_qty),
                    "baseline_forecast_quantity": base_qty,
                    "forecasted_demand_quantity": next_month_forecast_demand,
                    "next_month_forecast": next_month_forecast_demand,
                    "climate_snapshot": climate_snap,
                    "sales_competition_snapshot": _safe_json_loads(fc_row.get("sales_competition_snapshot")),
                    "supply_competition_snapshot": _safe_json_loads(fc_row.get("supply_competition_snapshot")),
                    "importation_snapshot": _safe_json_loads(fc_row.get("importation_snapshot")),
                    "forecast_series": fc_series,
                    "explanation": str(fc_row.get("explanation") or "").strip(),
                    "generated_at": fc_row["generated_at"].isoformat() if hasattr(fc_row.get("generated_at"), "isoformat") else None,
                    "historical_demand": historical_demand,
                    "current_month_sales": current_actual_sales,
                }

        return detail

    # Unlinked Miller online order (read-only view details)
    sql_moc = f"""
        SELECT
            moc.online_order_id,
            moc.batch_no,
            moc.warehouse_buyer_id AS warehouse_profile_id,
            wp.business_name AS branch_name,
            moc.supplier_profile_id,
            moc.miller_product_id,
            COALESCE(mp.product_name, 'Rice Supply') AS product_name,
            mp.product_description,
            mp.product_image,
            moc.ordered_quantity,
            moc.expected_arrival_date,
            moc.total_price,
            moc.status,
            moc.created_at,
            sp.business_name AS registered_business_name,
            sp.organization_name AS registered_organization_name,
            sp.official_contact_number AS registered_contact_number,
            sp.official_email AS registered_email,
            idr.target_arrival_date,
            idr.required_by_date,
            TRIM(CONCAT_WS(' ', NULLIF(TRIM(emp_req.first_name), ''), NULLIF(TRIM(emp_req.last_name), ''))) AS requested_by_name
        FROM miller_online_customer moc
        INNER JOIN warehouse_profiles wp
            ON wp.warehouse_profile_id = moc.warehouse_buyer_id
        LEFT JOIN miller_products mp
            ON mp.product_id = moc.miller_product_id
        LEFT JOIN supplier_profiles sp
            ON sp.supplier_profile_id = moc.supplier_profile_id
        LEFT JOIN warehouse_inbound_date_requirements idr
            ON idr.online_order_id = moc.online_order_id
           AND idr.warehouse_profile_id = moc.warehouse_buyer_id
        LEFT JOIN warehouse_employees emp_req
            ON emp_req.warehouse_employee_id = idr.set_by_employee_id
        WHERE moc.online_order_id = %s
          AND moc.warehouse_buyer_id IN ({placeholders})
          AND LOWER(TRIM(COALESCE(moc.status, ''))) != 'add to cart'
        LIMIT 1
    """
    with connection.cursor() as cursor:
        cursor.execute(sql_moc, [record_id, *branch_ids])
        row = _row_to_dict(cursor)

    if not row:
        return None

    wh_profile_id = int(row["warehouse_profile_id"])
    online_id = int(row["online_order_id"])
    receiving_summary = _fetch_receiving_summary(
        warehouse_profile_id=wh_profile_id,
        is_grainrise=True,
        online_order_id=online_id,
    )
    display_status = _map_unlinked_online_order_display_status(
        row.get("status"),
        row.get("ordered_quantity"),
        receiving_summary["total_received_raw"],
    )
    supplier_display = _compute_supplier_display_name(
        supplier_profile_id=row.get("supplier_profile_id"),
        registered_business_name=row.get("registered_business_name"),
        registered_organization_name=row.get("registered_organization_name"),
    )
    batch_no = str(row.get("batch_no") or "").strip() or f"PO-{online_id}"
    raw_qty = round(float(row.get("ordered_quantity") or 0.0), 2)

    detail = {
        "id": f"mo-{online_id}",
        "order_ref": f"mo-{online_id}",
        "source_type": "miller_online_order",
        "purchase_request_id": None,
        "online_order_id": online_id,
        "warehouse_profile_id": wh_profile_id,
        "branch_name": (row.get("branch_name") or "").strip(),
        "supplier_profile_id": int(row["supplier_profile_id"]) if row.get("supplier_profile_id") is not None else None,
        "warehouse_nongrainrise_supplier_contact_id": None,
        "supplier_source": "grainrise",
        "supplier_source_label": "GRAINRISE Miller",
        "supplier": supplier_display,
        "supplier_name": supplier_display,
        "supplier_contact_number": (row.get("registered_contact_number") or "").strip() or None,
        "supplier_email": (row.get("registered_email") or "").strip() or None,
        "batch_no": batch_no,
        "variant": str(row.get("product_name") or "").strip(),
        "product_name": str(row.get("product_name") or "").strip(),
        "product_description": _strip_html_to_plain(row.get("product_description")),
        "product_photo": row.get("product_photo"),
        "product_photo_url": _resolve_photo_url(row.get("product_photo")),
        "ordered_quantity": raw_qty,
        "ordered_quantity_formatted": format_readable_qty(raw_qty),
        "expected_arrival_date": str(row.get("expected_arrival_date"))[:10] if row.get("expected_arrival_date") else "",
        "expected_arrival_date_formatted": format_readable_date(row.get("expected_arrival_date")) or "—",
        "target_arrival_date": str(row.get("target_arrival_date"))[:10] if row.get("target_arrival_date") else "",
        "target_arrival_date_formatted": format_readable_date(row.get("target_arrival_date")) or "—",
        "required_by_date": str(row.get("required_by_date"))[:10] if row.get("required_by_date") else "",
        "required_by_date_formatted": format_readable_date(row.get("required_by_date")) or "—",
        "requested_by": (row.get("requested_by_name") or "").strip() or "Not Specified",
        "status": display_status,
        "raw_status": str(row.get("status") or "").strip(),
        "linked_online_order": {
            "online_order_id": online_id,
            "batch_no": batch_no,
            "status": str(row.get("status") or "").strip() or "Ordered",
            "total_price": round(float(row["total_price"]), 2) if row.get("total_price") is not None else None,
        },
        "created_at": row["created_at"].isoformat() if hasattr(row.get("created_at"), "isoformat") else None,
        "created_at_formatted": format_readable_date(row.get("created_at")) or "—",
        "historical_demand": [],
        "current_month_sales": 0.0,
        "forecast_support": None,
        "procurement_receiving": receiving_summary if display_status in ("partially_received", "received") else None,
        "declined_reason": None,
        "declined_at": None,
        "can_manage": False,
    }

    if display_status == "declined":
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT reason, created_at
                FROM warehouse_inbound_declined_reason
                WHERE online_order_id = %s
                  AND warehouse_profile_id = %s
                ORDER BY inbound_rejection_id DESC
                LIMIT 1
                """,
                [online_id, wh_profile_id],
            )
            dec_row = _row_to_dict(cursor)
        detail["declined_reason"] = (dec_row.get("reason") if dec_row else None) or "No reason provided."
        detail["declined_at"] = format_readable_date(dec_row.get("created_at")) if dec_row else None

    return detail

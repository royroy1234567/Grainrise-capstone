from urllib.parse import urlsplit
from django.db import connection

ALLOWED_WAREHOUSE_ENCODER_PREFIXES = (
    "/warehouse-encoder/dashboard",
    "/warehouse-encoder/stock",
    "/warehouse-encoder/orders",
    "/warehouse-encoder/requests",
    "/warehouse-encoder/profile",
)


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


def sanitize_warehouse_encoder_action_url(raw_url, title="", content=""):
    """
    Authorize and adapt notification destination URLs strictly to Warehouse Encoder routes.
    Blocks external/open-redirect URLs and unauthorized cross-role routes.
    """
    candidate = str(raw_url or "").strip()

    if candidate:
        # Reject absolute URLs, protocol-relative URLs, or javascript: schemes
        parsed = urlsplit(candidate)
        if not parsed.scheme and not parsed.netloc and candidate.startswith("/") and not candidate.startswith("//"):
            path = parsed.path
            query = f"?{parsed.query}" if parsed.query else ""

            # Adapt legacy/Miller encoder paths if present
            if path.startswith("/supplier-encoder/"):
                path = "/warehouse-encoder/" + path[len("/supplier-encoder/"):]
            elif path == "/supplier-encoder":
                path = "/warehouse-encoder/dashboard"

            if path == "/warehouse-encoder/stock-management":
                path = "/warehouse-encoder/stock"

            if any(
                path == prefix or path.startswith(prefix + "/")
                for prefix in ALLOWED_WAREHOUSE_ENCODER_PREFIXES
            ):
                return f"{path}{query}"

    # Fallback inference based on Warehouse notification category
    haystack = f"{title} {content}".lower()
    if "out of stock" in haystack or "0 kg" in haystack:
        return "/warehouse-encoder/stock?filter=no-stock"
    if "low stock" in haystack:
        return "/warehouse-encoder/stock?filter=low-stock"
    if "expired" in haystack or "expiry" in haystack:
        return "/warehouse-encoder/stock"
    if any(k in haystack for k in ("purchase", "approved", "declined", "rejected", "received", "receiving", "order")):
        return "/warehouse-encoder/orders"
    return "/warehouse-encoder/stock"


def _format_notification_row(row):
    """Format notification record for consistent JSON response matching Miller Encoder."""
    if not row:
        return None

    item = dict(row)
    created_at = item.get("created_at")
    seen_at = item.get("seen_at")

    if created_at is not None and hasattr(created_at, "isoformat"):
        created_at_str = created_at.isoformat()
    elif created_at is not None:
        created_at_str = str(created_at)
    else:
        created_at_str = None

    if seen_at is not None and hasattr(seen_at, "isoformat"):
        seen_at_str = seen_at.isoformat()
    elif seen_at is not None:
        seen_at_str = str(seen_at)
    else:
        seen_at_str = None

    status_val = str(item.get("status") or "unseen").lower().strip()
    is_seen = status_val == "seen"
    seen_by_name = (item.get("seen_by_name") or "").strip() or None
    title_str = str(item.get("notification_title") or "")
    content_str = str(item.get("notification_content") or "")
    safe_action_url = sanitize_warehouse_encoder_action_url(
        item.get("action_url"),
        title=title_str,
        content=content_str,
    )

    return {
        "notification_id": int(item["notification_id"]),
        "id": int(item["notification_id"]),
        "warehouse_profile_id": int(item["warehouse_profile_id"]),
        "employee_type": str(item.get("employee_type") or "encoder"),
        "notification_title": title_str,
        "title": title_str,
        "notification_content": content_str,
        "message": content_str,
        "content": content_str,
        "action_url": safe_action_url,
        "created_at": created_at_str,
        "status": status_val,
        "is_seen": is_seen,
        "is_read": is_seen,
        "seen_by_employee_id": (
            int(item["seen_by_employee_id"])
            if item.get("seen_by_employee_id") is not None
            else None
        ),
        "seen_by_name": seen_by_name,
        "seen_at": seen_at_str,
    }


def list_warehouse_encoder_notifications(warehouse_profile_id, limit=50, offset=0, status=None):
    """
    List notifications strictly scoped to authenticated `warehouse_profile_id`
    and `employee_type = 'encoder'`.
    Ordered newest first (`created_at DESC, notification_id DESC`).
    """
    params = [warehouse_profile_id]
    status_clause = ""

    if status in ("seen", "unseen"):
        status_clause = "AND wen.status = %s"
        params.append(status)

    try:
        limit_val = max(1, min(int(limit), 200))
    except (ValueError, TypeError):
        limit_val = 50

    try:
        offset_val = max(0, int(offset))
    except (ValueError, TypeError):
        offset_val = 0

    params.extend([limit_val, offset_val])

    query = f"""
        SELECT
            wen.notification_id,
            wen.warehouse_profile_id,
            wen.employee_type,
            wen.notification_title,
            wen.notification_content,
            wen.action_url,
            wen.created_at,
            wen.status,
            wen.seen_by_employee_id,
            wen.seen_at,
            TRIM(CONCAT(COALESCE(we.first_name, ''), ' ', COALESCE(we.last_name, ''))) AS seen_by_name
        FROM warehouse_employee_notifications wen
        LEFT JOIN warehouse_employees we
            ON we.warehouse_employee_id = wen.seen_by_employee_id
           AND we.warehouse_profile_id = wen.warehouse_profile_id
        WHERE wen.warehouse_profile_id = %s
          AND LOWER(TRIM(wen.employee_type)) = 'encoder'
          {status_clause}
        ORDER BY wen.created_at DESC, wen.notification_id DESC
        LIMIT %s OFFSET %s
    """

    with connection.cursor() as cursor:
        cursor.execute(query, params)
        rows = _rows_to_dicts(cursor)

    return [_format_notification_row(r) for r in rows]


def count_warehouse_encoder_notifications(warehouse_profile_id, status=None):
    """Count total notifications for this warehouse branch and employee_type = 'encoder'."""
    params = [warehouse_profile_id]
    status_clause = ""

    if status in ("seen", "unseen"):
        status_clause = "AND status = %s"
        params.append(status)

    query = f"""
        SELECT COUNT(*)
        FROM warehouse_employee_notifications
        WHERE warehouse_profile_id = %s
          AND LOWER(TRIM(employee_type)) = 'encoder'
          {status_clause}
    """

    with connection.cursor() as cursor:
        cursor.execute(query, params)
        row = cursor.fetchone()

    return int(row[0]) if row else 0


def get_warehouse_encoder_unseen_notification_count(warehouse_profile_id):
    """Return count of unseen notifications for this warehouse branch encoder role."""
    return count_warehouse_encoder_notifications(warehouse_profile_id, status="unseen")


def get_warehouse_encoder_notification_by_id(warehouse_profile_id, notification_id):
    """
    Retrieve a single notification strictly scoped to `warehouse_profile_id`
    and `employee_type = 'encoder'`.
    """
    query = """
        SELECT
            wen.notification_id,
            wen.warehouse_profile_id,
            wen.employee_type,
            wen.notification_title,
            wen.notification_content,
            wen.action_url,
            wen.created_at,
            wen.status,
            wen.seen_by_employee_id,
            wen.seen_at,
            TRIM(CONCAT(COALESCE(we.first_name, ''), ' ', COALESCE(we.last_name, ''))) AS seen_by_name
        FROM warehouse_employee_notifications wen
        LEFT JOIN warehouse_employees we
            ON we.warehouse_employee_id = wen.seen_by_employee_id
           AND we.warehouse_profile_id = wen.warehouse_profile_id
        WHERE wen.notification_id = %s
          AND wen.warehouse_profile_id = %s
          AND LOWER(TRIM(wen.employee_type)) = 'encoder'
        LIMIT 1
    """

    with connection.cursor() as cursor:
        cursor.execute(query, [notification_id, warehouse_profile_id])
        row = _row_to_dict(cursor)

    return _format_notification_row(row) if row else None

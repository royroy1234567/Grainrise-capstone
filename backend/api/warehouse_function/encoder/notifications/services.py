import logging
from django.db import connection, transaction

from .selectors import get_warehouse_encoder_notification_by_id

logger = logging.getLogger("grainrise.warehouse_encoder.notifications.services")


def mark_warehouse_encoder_notification_as_seen(
    warehouse_profile_id,
    warehouse_employee_id,
    notification_id,
):
    """
    Mark an individual Warehouse Encoder notification as seen inside an atomic transaction.

    Rules:
    - Strictly scoped to `warehouse_profile_id` and `employee_type = 'encoder'`.
    - Validates `warehouse_employee_id` belongs to `warehouse_profile_id`.
    - If `status = 'unseen'`:
      sets `status = 'seen'`, `seen_by_employee_id = warehouse_employee_id`, `seen_at = NOW()`.
    - If already `'seen'`, NEVER overwrites `seen_by_employee_id` or `seen_at`.
    - Returns the notification record, or None if not found / unauthorized.
    """
    with transaction.atomic():
        with connection.cursor() as cursor:
            # Lock the target notification row scoped strictly to branch & encoder role
            cursor.execute(
                """
                SELECT status
                FROM warehouse_employee_notifications
                WHERE notification_id = %s
                  AND warehouse_profile_id = %s
                  AND LOWER(TRIM(employee_type)) = 'encoder'
                FOR UPDATE
                """,
                [notification_id, warehouse_profile_id],
            )
            row = cursor.fetchone()
            if not row:
                return None

            current_status = str(row[0] or "unseen").strip().lower()
            if current_status == "unseen":
                cursor.execute(
                    """
                    UPDATE warehouse_employee_notifications
                    SET
                        status = 'seen',
                        seen_by_employee_id = %s,
                        seen_at = NOW()
                    WHERE notification_id = %s
                      AND warehouse_profile_id = %s
                      AND LOWER(TRIM(employee_type)) = 'encoder'
                      AND status = 'unseen'
                    """,
                    [warehouse_employee_id, notification_id, warehouse_profile_id],
                )

    return get_warehouse_encoder_notification_by_id(warehouse_profile_id, notification_id)

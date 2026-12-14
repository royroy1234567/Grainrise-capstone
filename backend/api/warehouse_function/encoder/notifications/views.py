import logging
from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response

from api.warehouse_function.warehouse_auth import warehouse_encoder_required
from .selectors import (
    count_warehouse_encoder_notifications,
    get_warehouse_encoder_unseen_notification_count,
    list_warehouse_encoder_notifications,
)
from .services import mark_warehouse_encoder_notification_as_seen

logger = logging.getLogger("grainrise.warehouse_encoder.notifications.views")


def _no_cache_response(payload, http_status):
    resp = Response(payload, status=http_status)
    resp["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    resp["Pragma"] = "no-cache"
    resp["Expires"] = "0"
    return resp


@api_view(["GET"])
@warehouse_encoder_required
def warehouse_encoder_notifications_list_view(request):
    """
    GET /api/warehouse/encoder/notifications/
    Return notifications strictly for the authenticated Warehouse branch and
    `employee_type = 'encoder'`. Supports `?status=all|seen|unseen`, `?limit=`, `?offset=`.
    Ordered newest first with unseen count included.
    """
    warehouse_profile_id = request.grainrise_warehouse_profile_id

    try:
        limit = request.query_params.get("limit", 50)
        offset = request.query_params.get("offset", 0)
        status_filter = request.query_params.get("status", None)
        if status_filter:
            status_filter = str(status_filter).strip().lower()
            if status_filter not in ("seen", "unseen"):
                status_filter = None

        notifications = list_warehouse_encoder_notifications(
            warehouse_profile_id=warehouse_profile_id,
            limit=limit,
            offset=offset,
            status=status_filter,
        )

        unseen_count = get_warehouse_encoder_unseen_notification_count(warehouse_profile_id)
        total_count = count_warehouse_encoder_notifications(
            warehouse_profile_id, status=status_filter
        )

        return _no_cache_response(
            {
                "success": True,
                "unseen_count": unseen_count,
                "count": len(notifications),
                "total_count": total_count,
                "notifications": notifications,
            },
            status.HTTP_200_OK,
        )
    except Exception as exc:
        logger.exception("Failed to list warehouse encoder notifications: %s", exc)
        return _no_cache_response(
            {
                "success": False,
                "message": "Failed to retrieve notifications.",
                "error": str(exc),
            },
            status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


@api_view(["POST"])
@warehouse_encoder_required
def warehouse_encoder_mark_notification_seen_view(request, notification_id):
    """
    POST /api/warehouse/encoder/notifications/<notification_id>/seen/
    Mark an individual Warehouse Encoder notification as seen.
    Saves `seen_by_employee_id` and `seen_at` only if currently `'unseen'`.
    Preserves original `seen_by_employee_id` and `seen_at` if already `'seen'`.
    """
    warehouse_profile_id = request.grainrise_warehouse_profile_id
    warehouse_employee_id = request.grainrise_warehouse_employee_id

    try:
        updated_notification = mark_warehouse_encoder_notification_as_seen(
            warehouse_profile_id=warehouse_profile_id,
            warehouse_employee_id=warehouse_employee_id,
            notification_id=notification_id,
        )

        if not updated_notification:
            return _no_cache_response(
                {
                    "success": False,
                    "message": "Notification not found or access denied.",
                },
                status.HTTP_404_NOT_FOUND,
            )

        unseen_count = get_warehouse_encoder_unseen_notification_count(warehouse_profile_id)

        return _no_cache_response(
            {
                "success": True,
                "message": "Notification marked as seen.",
                "notification": updated_notification,
                "unseen_count": unseen_count,
            },
            status.HTTP_200_OK,
        )
    except Exception as exc:
        logger.exception(
            "Failed to mark warehouse encoder notification %s as seen: %s",
            notification_id,
            exc,
        )
        return _no_cache_response(
            {
                "success": False,
                "message": "Failed to update notification.",
                "error": str(exc),
            },
            status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

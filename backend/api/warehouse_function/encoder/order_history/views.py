import logging

from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt

from api.warehouse_function.warehouse_auth import warehouse_encoder_required
from .selectors import (
    get_warehouse_encoder_order_history_detail,
    get_warehouse_encoder_order_history_list,
)

logger = logging.getLogger("grainrise.warehouse_encoder.order_history.views")


def _no_store_json(payload, status_code=200):
    resp = JsonResponse(payload, status=status_code)
    resp["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    resp["Pragma"] = "no-cache"
    return resp


@csrf_exempt
@warehouse_encoder_required
def warehouse_order_history_list_view(request):
    """
    GET /api/warehouse/encoder/order-history/
    Read-only list of Warehouse purchase requests and unlinked Miller online orders
    strictly scoped to the authenticated Warehouse Encoder's `warehouse_profile_id`.
    """
    if request.method != "GET":
        return _no_store_json(
            {"success": False, "message": "Method not allowed. Use GET."},
            status_code=405,
        )

    warehouse_profile_id = request.grainrise_warehouse_profile_id
    search = request.GET.get("search")
    source = request.GET.get("source")
    status_filter = request.GET.get("status")
    start_date = request.GET.get("start_date")
    end_date = request.GET.get("end_date")
    sort_by = request.GET.get("sort_by")

    try:
        orders = get_warehouse_encoder_order_history_list(
            warehouse_profile_id=warehouse_profile_id,
            search=search,
            source=source,
            status_filter=status_filter,
            start_date=start_date,
            end_date=end_date,
            sort_by=sort_by,
        )
        return _no_store_json(
            {
                "success": True,
                "count": len(orders),
                "data": orders,
            },
            status_code=200,
        )
    except Exception as exc:
        logger.exception("Error retrieving warehouse encoder order history: %s", exc)
        return _no_store_json(
            {"success": False, "message": "Failed to retrieve order history."},
            status_code=500,
        )


@csrf_exempt
@warehouse_encoder_required
def warehouse_order_history_detail_view(request, order_ref):
    """
    GET /api/warehouse/encoder/order-history/<order_ref>/
    Read-only comprehensive order transaction details strictly scoped to the
    authenticated Warehouse Encoder's `warehouse_profile_id`.
    """
    if request.method != "GET":
        return _no_store_json(
            {"success": False, "message": "Method not allowed. Use GET."},
            status_code=405,
        )

    warehouse_profile_id = request.grainrise_warehouse_profile_id

    if not order_ref or not str(order_ref).strip():
        return _no_store_json(
            {"success": False, "message": "Invalid order reference provided."},
            status_code=400,
        )

    try:
        detail = get_warehouse_encoder_order_history_detail(
            warehouse_profile_id=warehouse_profile_id,
            order_ref=order_ref,
        )
        if not detail:
            return _no_store_json(
                {"success": False, "message": "Order not found or access denied."},
                status_code=404,
            )
        return _no_store_json(
            {
                "success": True,
                "data": detail,
            },
            status_code=200,
        )
    except Exception as exc:
        logger.exception(
            "Error retrieving warehouse encoder order detail %s: %s", order_ref, exc
        )
        return _no_store_json(
            {"success": False, "message": "Failed to retrieve order details."},
            status_code=500,
        )

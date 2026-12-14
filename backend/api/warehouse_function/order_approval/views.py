import json
import logging

from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response

from api.warehouse_function.warehouse_auth import warehouse_manager_required
from .selectors import (
    get_warehouse_manager_order_detail,
    list_warehouse_manager_orders,
)
from .services import (
    InvalidOrderStateError,
    OrderApprovalError,
    OrderNotFoundError,
    approve_warehouse_manager_order,
    decline_warehouse_manager_order,
    edit_warehouse_manager_order,
)

logger = logging.getLogger("grainrise.warehouse_manager.order_approval.views")


def _no_store_response(payload, http_status):
    resp = Response(payload, status=http_status)
    resp["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    resp["Pragma"] = "no-cache"
    return resp


def _parse_body(request):
    if hasattr(request, "data") and isinstance(request.data, dict):
        return request.data
    try:
        raw = request.body.decode("utf-8")
        return json.loads(raw) if raw else {}
    except Exception:
        return {}


@api_view(["GET"])
@warehouse_manager_required
def list_warehouse_orders_view(request):
    """
    GET /api/warehouse/order-approval/
    List Warehouse purchase requests and unlinked Miller online orders for
    branches owned by the authenticated Warehouse Manager.
    """
    manager_user_id = request.grainrise_warehouse_manager_id
    warehouse_profile_id = request.query_params.get("warehouse_profile_id")
    search = request.query_params.get("search")
    status_filter = request.query_params.get("status")
    start_date = request.query_params.get("start_date")
    end_date = request.query_params.get("end_date")

    try:
        orders, branches = list_warehouse_manager_orders(
            manager_user_id=manager_user_id,
            warehouse_profile_id=warehouse_profile_id,
            search=search,
            status_filter=status_filter,
            start_date=start_date,
            end_date=end_date,
        )
        return _no_store_response(
            {
                "success": True,
                "count": len(orders),
                "orders": orders,
                "branches": branches,
            },
            status.HTTP_200_OK,
        )
    except PermissionError as exc:
        return _no_store_response(
            {"success": False, "message": str(exc)},
            status.HTTP_403_FORBIDDEN,
        )
    except Exception as exc:
        logger.exception("Failed to list warehouse manager orders: %s", exc)
        return _no_store_response(
            {"success": False, "message": "Failed to retrieve order approval list."},
            status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


@api_view(["GET"])
@warehouse_manager_required
def detail_warehouse_order_view(request, order_ref):
    """
    GET /api/warehouse/order-approval/<order_ref>/
    Retrieve comprehensive Order Approval details (including saved forecast
    snapshot for Requested orders, receiving/payment records for Received /
    Partially Received orders, and decline reason for Declined orders).
    """
    manager_user_id = request.grainrise_warehouse_manager_id

    try:
        order = get_warehouse_manager_order_detail(
            manager_user_id=manager_user_id,
            order_ref=order_ref,
        )
        if not order:
            return _no_store_response(
                {"success": False, "message": "Order not found or access denied."},
                status.HTTP_404_NOT_FOUND,
            )
        return _no_store_response(
            {"success": True, "order": order},
            status.HTTP_200_OK,
        )
    except Exception as exc:
        logger.exception("Failed to fetch warehouse order detail %s: %s", order_ref, exc)
        return _no_store_response(
            {"success": False, "message": "Failed to retrieve order details."},
            status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


@api_view(["POST"])
@warehouse_manager_required
def edit_warehouse_order_view(request, order_ref):
    """
    POST /api/warehouse/order-approval/<order_ref>/edit/
    Update allowed quantity and date fields on a Requested purchase request.
    """
    manager_user_id = request.grainrise_warehouse_manager_id
    body = _parse_body(request)

    try:
        updated_order = edit_warehouse_manager_order(
            manager_user_id=manager_user_id,
            order_ref=order_ref,
            ordered_quantity=body.get("ordered_quantity"),
            expected_arrival_date=body.get("expected_arrival_date"),
            target_arrival_date=body.get("target_arrival_date"),
            required_by_date=body.get("required_by_date"),
        )
        return _no_store_response(
            {
                "success": True,
                "message": "Order details successfully updated.",
                "order": updated_order,
            },
            status.HTTP_200_OK,
        )
    except OrderNotFoundError as exc:
        return _no_store_response({"success": False, "message": str(exc)}, status.HTTP_404_NOT_FOUND)
    except InvalidOrderStateError as exc:
        return _no_store_response({"success": False, "message": str(exc)}, status.HTTP_400_BAD_REQUEST)
    except OrderApprovalError as exc:
        resp_body = {"success": False, "message": str(exc)}
        if getattr(exc, "field", None):
            resp_body["field"] = exc.field
        if getattr(exc, "errors", None):
            resp_body["errors"] = exc.errors
        return _no_store_response(resp_body, status.HTTP_400_BAD_REQUEST)
    except Exception as exc:
        logger.exception("Failed to edit warehouse order %s: %s", order_ref, exc)
        return _no_store_response(
            {"success": False, "message": "Failed to update order details."},
            status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


@api_view(["POST"])
@warehouse_manager_required
def decline_warehouse_order_view(request, order_ref):
    """
    POST /api/warehouse/order-approval/<order_ref>/decline/
    Decline a Requested purchase request with a mandatory reason and notify Encoder.
    """
    manager_user_id = request.grainrise_warehouse_manager_id
    body = _parse_body(request)

    try:
        decline_warehouse_manager_order(
            manager_user_id=manager_user_id,
            order_ref=order_ref,
            reason=body.get("reason"),
        )
        return _no_store_response(
            {"success": True, "message": "Order successfully declined."},
            status.HTTP_200_OK,
        )
    except OrderNotFoundError as exc:
        return _no_store_response({"success": False, "message": str(exc)}, status.HTTP_404_NOT_FOUND)
    except InvalidOrderStateError as exc:
        return _no_store_response({"success": False, "message": str(exc)}, status.HTTP_400_BAD_REQUEST)
    except OrderApprovalError as exc:
        resp_body = {"success": False, "message": str(exc)}
        if getattr(exc, "field", None):
            resp_body["field"] = exc.field
        if getattr(exc, "errors", None):
            resp_body["errors"] = exc.errors
        return _no_store_response(resp_body, status.HTTP_400_BAD_REQUEST)
    except Exception as exc:
        logger.exception("Failed to decline warehouse order %s: %s", order_ref, exc)
        return _no_store_response(
            {"success": False, "message": "Failed to decline order."},
            status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


@api_view(["POST"])
@warehouse_manager_required
def approve_warehouse_order_view(request, order_ref):
    """
    POST /api/warehouse/order-approval/<order_ref>/approve/
    Approve a Requested purchase request:
    - Registered GRAINRISE Miller -> atomically creates `miller_online_customer` order,
      links `miller_online_order_id`, notifies Encoder & Miller Sales.
    - Non-GRAINRISE Supplier -> authorizes external inbound order, keeps
      `miller_online_order_id` NULL, notifies Encoder & Warehouse Procurement.
    """
    manager_user_id = request.grainrise_warehouse_manager_id

    try:
        result = approve_warehouse_manager_order(
            manager_user_id=manager_user_id,
            order_ref=order_ref,
        )
        return _no_store_response(
            {
                "success": True,
                "message": "Order successfully approved.",
                "approval": result,
            },
            status.HTTP_200_OK,
        )
    except OrderNotFoundError as exc:
        return _no_store_response({"success": False, "message": str(exc)}, status.HTTP_404_NOT_FOUND)
    except InvalidOrderStateError as exc:
        return _no_store_response({"success": False, "message": str(exc)}, status.HTTP_400_BAD_REQUEST)
    except OrderApprovalError as exc:
        resp_body = {"success": False, "message": str(exc)}
        if getattr(exc, "field", None):
            resp_body["field"] = exc.field
        if getattr(exc, "errors", None):
            resp_body["errors"] = exc.errors
        return _no_store_response(resp_body, status.HTTP_400_BAD_REQUEST)
    except Exception as exc:
        logger.exception("Failed to approve warehouse order %s: %s", order_ref, exc)
        return _no_store_response(
            {"success": False, "message": "Failed to approve order."},
            status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

import json
import logging
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods

from api.farmer_function.farmer_auth import farmer_required
from .selectors import list_farmer_miller_orders, get_farmer_miller_order_detail
from .services import confirm_farmer_miller_order, reject_farmer_miller_order

logger = logging.getLogger(__name__)


def _parse_json(request):
    """Parse JSON body safely."""
    try:
        if request.body:
            return json.loads(request.body.decode("utf-8"))
    except Exception:
        pass
    return {}


@require_http_methods(["GET"])
@farmer_required
def list_miller_orders(request):
    """
    List inbound orders assigned to the logged-in Farmer.
    Supports query parameter 'scope':
      - 'active' (default): status = 'ordered'
      - 'history': status IN ('farmer_confirmed', 'farmer_declined')
    """
    farmer = request.farmer
    farmer_user_id = farmer["user_id"]
    farm_profile_id = request.GET.get("farm_profile_id") or farmer.get("farm_profile_id")

    scope = request.GET.get("scope", "active")
    search = request.GET.get("search")
    start_date = request.GET.get("start_date")
    end_date = request.GET.get("end_date")
    sort = request.GET.get("sort", "newest")
    page = request.GET.get("page", 1)
    page_size = request.GET.get("page_size", 10)

    try:
        result = list_farmer_miller_orders(
            farmer_user_id=farmer_user_id,
            farm_profile_id=farm_profile_id,
            search=search,
            start_date=start_date,
            end_date=end_date,
            sort=sort,
            page=page,
            page_size=page_size,
            scope=scope,
        )
        return JsonResponse({"success": True, "data": result["orders"], "pagination": result["pagination"]})
    except Exception as e:
        logger.exception("Error listing farmer miller orders: %s", e)
        return JsonResponse({"success": False, "message": "Failed to load miller orders.", "detail": str(e)}, status=500)


@require_http_methods(["GET"])
@farmer_required
def list_miller_orders_history(request):
    """
    Dedicated endpoint for historical inbound orders with status IN ('farmer_confirmed', 'farmer_declined').
    """
    farmer = request.farmer
    farmer_user_id = farmer["user_id"]
    farm_profile_id = request.GET.get("farm_profile_id") or farmer.get("farm_profile_id")

    search = request.GET.get("search")
    start_date = request.GET.get("start_date")
    end_date = request.GET.get("end_date")
    sort = request.GET.get("sort", "newest")
    page = request.GET.get("page", 1)
    page_size = request.GET.get("page_size", 10)

    try:
        result = list_farmer_miller_orders(
            farmer_user_id=farmer_user_id,
            farm_profile_id=farm_profile_id,
            search=search,
            start_date=start_date,
            end_date=end_date,
            sort=sort,
            page=page,
            page_size=page_size,
            scope="history",
        )
        return JsonResponse({"success": True, "data": result["orders"], "pagination": result["pagination"]})
    except Exception as e:
        logger.exception("Error listing farmer miller orders history: %s", e)
        return JsonResponse({"success": False, "message": "Failed to load miller orders history.", "detail": str(e)}, status=500)


@require_http_methods(["GET"])
@farmer_required
def get_miller_order_detail_view(request, inbound_order_id):
    """
    Retrieve details of a single Miller inbound order.
    """
    farmer = request.farmer
    farmer_user_id = farmer["user_id"]
    farm_profile_id = request.GET.get("farm_profile_id") or farmer.get("farm_profile_id")

    try:
        detail = get_farmer_miller_order_detail(
            farmer_user_id=farmer_user_id,
            inbound_order_id=inbound_order_id,
            farm_profile_id=farm_profile_id,
        )
        if not detail:
            return JsonResponse({"success": False, "message": "Order not found or access denied."}, status=404)

        return JsonResponse({"success": True, "data": detail})
    except Exception as e:
        logger.exception("Error retrieving miller order detail: %s", e)
        return JsonResponse({"success": False, "message": "Failed to retrieve order details.", "detail": str(e)}, status=500)


@csrf_exempt
@require_http_methods(["POST"])
@farmer_required
def confirm_miller_order_view(request, inbound_order_id):
    """
    Confirm an ordered Miller inbound order.
    Saves:
      - farmer_selling_price_per_kg
      - farmer_terms
      - status = 'farmer_confirmed'
    Deducts:
      - ordered_quantity from existing_grainrise_farmer_products.stock_quantity_kg
    """
    farmer = request.farmer
    farmer_user_id = farmer["user_id"]
    farm_profile_id = request.GET.get("farm_profile_id") or farmer.get("farm_profile_id")

    payload = _parse_json(request)

    try:
        res = confirm_farmer_miller_order(
            farmer_user_id=farmer_user_id,
            farm_profile_id=farm_profile_id,
            inbound_order_id=inbound_order_id,
            data=payload,
        )
        if not res.get("success"):
            return JsonResponse(res, status=400)
        return JsonResponse(res, status=200)
    except PermissionError as pe:
        return JsonResponse({"success": False, "message": str(pe), "detail": str(pe)}, status=403)
    except ValueError as ve:
        return JsonResponse({"success": False, "message": str(ve)}, status=400)
    except Exception as e:
        logger.exception("Error confirming miller order: %s", e)
        return JsonResponse({"success": False, "message": "Failed to confirm order.", "detail": str(e)}, status=500)


@csrf_exempt
@require_http_methods(["POST"])
@farmer_required
def reject_miller_order_view(request, inbound_order_id):
    """
    Reject an ordered Miller inbound order.
    Updates status to 'farmer_declined' and dispatches rejection message to the Miller owner.
    """
    farmer = request.farmer
    farmer_user_id = farmer["user_id"]
    farm_profile_id = request.GET.get("farm_profile_id") or farmer.get("farm_profile_id")

    payload = _parse_json(request)

    try:
        res = reject_farmer_miller_order(
            farmer_user_id=farmer_user_id,
            farm_profile_id=farm_profile_id,
            inbound_order_id=inbound_order_id,
            data=payload,
        )
        return JsonResponse(res, status=200)
    except PermissionError as pe:
        return JsonResponse({"success": False, "message": str(pe), "detail": str(pe)}, status=403)
    except ValueError as ve:
        return JsonResponse({"success": False, "message": str(ve)}, status=400)
    except Exception as e:
        logger.exception("Error rejecting miller order: %s", e)
        return JsonResponse({"success": False, "message": "Failed to decline order.", "detail": str(e)}, status=500)

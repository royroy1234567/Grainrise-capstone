import logging
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt

from api.warehouse_function.warehouse_auth import warehouse_encoder_required
from .selectors import (
    get_inventory_overview_distribution,
    get_inventory_status_breakdown,
    get_low_stock_distribution,
    get_pending_order_requests,
    get_recent_inventory_activity,
    get_warehouse_branch_info,
    get_warehouse_encoder_dashboard_kpis,
)
from .services import (
    get_current_snapshot_status_only,
    get_or_refresh_warehouse_cds_snapshot,
)

logger = logging.getLogger("grainrise.warehouse_encoder.dashboard.views")


def _no_cache_json(payload, status=200):
    resp = JsonResponse(payload, status=status)
    resp["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    resp["Pragma"] = "no-cache"
    resp["Expires"] = "0"
    return resp


@csrf_exempt
@warehouse_encoder_required
def warehouse_encoder_dashboard_overview_view(request):
    """
    GET /api/warehouse/encoder/dashboard/
    Retrieve Warehouse Encoder Dashboard data strictly scoped to the authenticated
    encoder's `warehouse_profile_id` resolved server-side from JWT + DB.
    Never calls Copernicus CDS directly and never blocks ordinary loading with slow AI calls.
    """
    if request.method != "GET":
        return _no_cache_json(
            {"success": False, "message": "Method not allowed. Use GET."},
            status=405,
        )

    warehouse_profile_id = request.grainrise_warehouse_profile_id

    try:
        branch_info = get_warehouse_branch_info(warehouse_profile_id) or {}
        kpis = get_warehouse_encoder_dashboard_kpis(warehouse_profile_id)
        inv_status = get_inventory_status_breakdown(warehouse_profile_id)
        inv_overview = get_inventory_overview_distribution(warehouse_profile_id)
        low_stock_dist = get_low_stock_distribution(warehouse_profile_id)
        recent_activity = get_recent_inventory_activity(warehouse_profile_id, limit=5)
        pending_orders = get_pending_order_requests(warehouse_profile_id, limit=5)
        weekly_snapshot = get_or_refresh_warehouse_cds_snapshot(
            warehouse_profile_id,
            allow_background=True,
            force_sync=False,
        )

        branch_location = ", ".join(
            p
            for p in [
                str(branch_info.get("municipality") or "").strip(),
                str(branch_info.get("province") or "").strip(),
            ]
            if p
        )

        return _no_cache_json(
            {
                "success": True,
                "data": {
                    "branch": {
                        "warehouse_profile_id": warehouse_profile_id,
                        "business_name": branch_info.get("business_name") or "",
                        "organization_name": branch_info.get("organization_name") or "",
                        "province": branch_info.get("province") or "",
                        "municipality": branch_info.get("municipality") or "",
                        "barangay": branch_info.get("barangay") or "",
                        "location_label": branch_location,
                    },
                    "kpis": kpis,
                    "inventory_status": inv_status,
                    "inventory_overview": inv_overview,
                    "low_stock_distributions": low_stock_dist,
                    "recent_activity": recent_activity,
                    "pending_orders": pending_orders,
                    "weekly_cds_snapshot": weekly_snapshot,
                },
            },
            status=200,
        )
    except Exception as exc:
        logger.exception("Error loading Warehouse Encoder Dashboard: %s", exc)
        return _no_cache_json(
            {"success": False, "message": "Failed to load dashboard data."},
            status=500,
        )


@csrf_exempt
@warehouse_encoder_required
def warehouse_encoder_climate_snapshot_view(request):
    """
    GET /api/warehouse/encoder/dashboard/climate-snapshot/
    Lightweight read-only polling endpoint to check when an asynchronous
    7-day climate + AI shelf health snapshot has finished storing in DB.
    """
    if request.method != "GET":
        return _no_cache_json(
            {"success": False, "message": "Method not allowed. Use GET."},
            status=405,
        )

    warehouse_profile_id = request.grainrise_warehouse_profile_id

    try:
        weekly_snapshot = get_current_snapshot_status_only(warehouse_profile_id)
        return _no_cache_json(
            {
                "success": True,
                "data": {
                    "weekly_cds_snapshot": weekly_snapshot,
                },
            },
            status=200,
        )
    except Exception as exc:
        logger.exception("Error polling Warehouse Encoder climate snapshot: %s", exc)
        return _no_cache_json(
            {"success": False, "message": "Failed to retrieve climate snapshot status."},
            status=500,
        )

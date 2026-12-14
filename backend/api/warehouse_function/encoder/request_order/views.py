import logging

from rest_framework.decorators import api_view, parser_classes
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from api.warehouse_function.warehouse_auth import warehouse_encoder_required
from .forecasting import generate_warehouse_demand_forecast
from .selectors import (
    get_warehouse_branch_info,
    get_warehouse_current_month_sales,
    get_warehouse_historical_product_demand,
    get_warehouse_product_for_request,
    list_eligible_warehouse_request_products,
    resolve_registered_miller_product_match,
)
from .services import (
    BatchCollisionError,
    DuplicateOngoingRequestError,
    build_warehouse_batch_number,
    create_warehouse_encoder_request_order,
)

logger = logging.getLogger("grainrise.warehouse_encoder.request_order.views")


def _no_store_response(payload, status_code=200):
    resp = Response(payload, status=status_code)
    resp["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    resp["Pragma"] = "no-cache"
    return resp


def _safe_int_or_none(val):
    if val is None or str(val).strip() == "":
        return None
    try:
        return int(val)
    except (TypeError, ValueError):
        return None


@api_view(["GET"])
@warehouse_encoder_required
def eligible_products_view(request):
    """
    GET /api/warehouse/encoder/request-orders/eligible-products/
    Returns eligible warehouse inventory products (excluding healthy stock, unmilled
    stock, inactive suppliers, and variants with ongoing branch-scoped requests)
    along with authenticated branch metadata.
    """
    warehouse_profile_id = request.grainrise_warehouse_profile_id

    try:
        products = list_eligible_warehouse_request_products(warehouse_profile_id)
        branch_info = get_warehouse_branch_info(warehouse_profile_id) or {}
        return _no_store_response(
            {
                "success": True,
                "status": "success",
                "data": {
                    "products": products,
                    "branch_info": {
                        "warehouse_profile_id": branch_info.get("warehouse_profile_id", warehouse_profile_id),
                        "business_name": branch_info.get("business_name") or branch_info.get("organization_name") or "",
                        "organization_name": branch_info.get("organization_name") or "",
                        "province": branch_info.get("province") or "",
                        "municipality": branch_info.get("municipality") or "",
                        "barangay": branch_info.get("barangay") or "",
                    },
                },
            },
            status_code=200,
        )
    except Exception as exc:
        logger.exception("Failed to list eligible warehouse request products: %s", exc)
        return _no_store_response(
            {"success": False, "status": "error", "message": "Failed to retrieve eligible products."},
            status_code=500,
        )


@api_view(["POST"])
@parser_classes([JSONParser])
@warehouse_encoder_required
def generate_forecast_view(request):
    """
    POST /api/warehouse/encoder/request-orders/forecast/
    Generates Warehouse demand forecast, historical sales aggregation, stored 3-month
    regional Copernicus CDS climate extraction, Forecast Guide, batch preview, and
    signed server-integrity forecast token.
    """
    warehouse_profile_id = request.grainrise_warehouse_profile_id
    warehouse_employee_id = request.grainrise_warehouse_employee_id

    data = request.data if isinstance(request.data, dict) else {}
    product_id = _safe_int_or_none(data.get("product_id"))
    supplier_key = data.get("supplier_key")
    supplier_profile_id = _safe_int_or_none(data.get("supplier_profile_id"))
    external_contact_id = _safe_int_or_none(
        data.get("warehouse_nongrainrise_supplier_contact_id") or data.get("external_contact_id")
    )
    force_refresh = bool(data.get("force_refresh"))

    if not product_id:
        return _no_store_response(
            {"success": False, "status": "error", "message": "product_id is required."},
            status_code=400,
        )

    try:
        product = get_warehouse_product_for_request(
            warehouse_profile_id=warehouse_profile_id,
            product_id=product_id,
            supplier_profile_id=supplier_profile_id,
            external_contact_id=external_contact_id,
            supplier_key=supplier_key,
        )
        branch_info = get_warehouse_branch_info(warehouse_profile_id) or {}

        matching_ids = product.get("matching_product_ids") or [product["product_id"]]
        historical_demand = get_warehouse_historical_product_demand(warehouse_profile_id, matching_ids)
        current_month_sales = get_warehouse_current_month_sales(warehouse_profile_id, matching_ids)

        forecast_bundle = generate_warehouse_demand_forecast(
            warehouse_profile_id=warehouse_profile_id,
            warehouse_employee_id=warehouse_employee_id,
            product=product,
            branch_info=branch_info,
            historical_sales=historical_demand,
            current_month_sales=current_month_sales,
            force_refresh=force_refresh,
        )

        miller_match = (
            resolve_registered_miller_product_match(
                product["supplier_profile_id"],
                product["product_name"],
            )
            if product["supplier_source"] == "grainrise" and product["supplier_profile_id"] is not None
            else {
                "resolution_status": "not_applicable",
                "miller_product_id": None,
                "available_stock_kg": None,
                "match_count": 0,
                "has_catalog_listing": False,
                "allocation_note": None,
            }
        )

        batch_preview = build_warehouse_batch_number(
            product_name=product["product_name"],
            warehouse_business_name=branch_info.get("business_name") or branch_info.get("organization_name") or "WH",
            supplier_business_name=product["supplier_display_name"],
        )

        return _no_store_response(
            {
                "success": True,
                "status": "success",
                "data": {
                    "product_id": product["product_id"],
                    "supplier_key": product["supplier_key"],
                    "supplier_source": product["supplier_source"],
                    "supplier_display_name": product["supplier_display_name"],
                    "batch_number_preview": batch_preview,
                    "historical_demand": historical_demand,
                    "current_month_sales": current_month_sales,
                    "cds_climate": forecast_bundle["cds_climate"],
                    "forecast": forecast_bundle["forecast"],
                    "forecast_month": forecast_bundle["forecast_month"],
                    "forecast_token": forecast_bundle["forecast_token"],
                    "is_fallback": forecast_bundle["is_fallback"],
                    "generated_at": forecast_bundle["generated_at"],
                    "miller_match": miller_match,
                },
            },
            status_code=200,
        )
    except ValueError as exc:
        msg = str(exc)
        status_code = 409 if "ongoing purchase request" in msg.lower() else 400
        return _no_store_response({"success": False, "status": "error", "message": msg}, status_code=status_code)
    except Exception as exc:
        logger.exception("Failed to generate warehouse demand forecast: %s", exc)
        return _no_store_response(
            {"success": False, "status": "error", "message": "Failed to generate demand forecast."},
            status_code=500,
        )


@api_view(["POST"])
@parser_classes([MultiPartParser, FormParser, JSONParser])
@warehouse_encoder_required
def create_request_order_view(request):
    """
    POST /api/warehouse/encoder/request-orders/create/
    Atomically persists an internal Warehouse Encoder purchase request, date
    requirements, and exact verified forecast snapshot.
    """
    warehouse_profile_id = request.grainrise_warehouse_profile_id
    warehouse_employee_id = request.grainrise_warehouse_employee_id

    data = request.data
    replacement_file = request.FILES.get("replacement_file")

    product_id = _safe_int_or_none(data.get("product_id"))
    supplier_key = data.get("supplier_key")
    supplier_profile_id = _safe_int_or_none(data.get("supplier_profile_id"))
    external_contact_id = _safe_int_or_none(
        data.get("warehouse_nongrainrise_supplier_contact_id") or data.get("external_contact_id")
    )

    try:
        created = create_warehouse_encoder_request_order(
            warehouse_profile_id=warehouse_profile_id,
            warehouse_employee_id=warehouse_employee_id,
            product_id=product_id,
            supplier_key=supplier_key,
            supplier_profile_id=supplier_profile_id,
            external_contact_id=external_contact_id,
            order_quantity=data.get("order_quantity"),
            target_arrival_date=data.get("target_arrival_date"),
            required_by_date=data.get("required_by_date"),
            notes=data.get("notes"),
            replacement_file=replacement_file,
            forecast_data=data.get("forecast_data"),
            forecast_token=data.get("forecast_token"),
        )
        return _no_store_response(
            {
                "success": True,
                "status": "success",
                "message": "Warehouse purchase request submitted successfully.",
                "data": created,
            },
            status_code=201,
        )
    except (DuplicateOngoingRequestError, BatchCollisionError) as exc:
        return _no_store_response(
            {"success": False, "status": "error", "message": str(exc)},
            status_code=409,
        )
    except ValueError as exc:
        return _no_store_response(
            {"success": False, "status": "error", "message": str(exc)},
            status_code=400,
        )
    except Exception as exc:
        logger.exception("Failed to submit warehouse request order: %s", exc)
        return _no_store_response(
            {"success": False, "status": "error", "message": "Failed to submit purchase request. Please try again."},
            status_code=500,
        )

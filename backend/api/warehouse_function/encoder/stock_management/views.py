import logging

from django.conf import settings
from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response

from api.warehouse_function.warehouse_auth import warehouse_encoder_required
from .selectors import (
    get_warehouse_encoder_product,
    list_warehouse_encoder_products,
    list_warehouse_encoder_suppliers,
)
from .services import (
    archive_warehouse_product,
    create_manual_warehouse_product,
    delete_archived_warehouse_product,
    delete_warehouse_product_image_file,
    restore_warehouse_product,
    save_warehouse_product_image_file,
    update_active_warehouse_product,
)

logger = logging.getLogger("grainrise.warehouse_encoder.stock_management.views")


def _no_cache_response(payload, http_status):
    resp = Response(payload, status=http_status)
    resp["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    resp["Pragma"] = "no-cache"
    resp["Expires"] = "0"
    return resp


# ============================================================
# PRODUCTS COLLECTION (GET list, POST create)
# ============================================================

@api_view(["GET", "POST"])
@warehouse_encoder_required
def products_collection_view(request):
    """
    GET  /api/warehouse/encoder/stock-management/products/
    POST /api/warehouse/encoder/stock-management/products/
    """
    warehouse_profile_id = request.grainrise_warehouse_profile_id

    if request.method == "POST":
        return _create_product(request, warehouse_profile_id)
    return _list_products(request, warehouse_profile_id)


def _list_products(request, warehouse_profile_id):
    """List warehouse products with optional ?status=active|archived."""
    try:
        raw_status = request.query_params.get("status")
        status_filter = None

        if raw_status is not None and str(raw_status).strip() != "":
            status_filter = str(raw_status).strip().lower()
            allowed_statuses = {"active", "archived"}
            if status_filter not in allowed_statuses:
                return _no_cache_response(
                    {
                        "success": False,
                        "message": (
                            f"Invalid status filter '{status_filter}'. "
                            "Allowed values: active, archived."
                        ),
                    },
                    status.HTTP_400_BAD_REQUEST,
                )

        products = list_warehouse_encoder_products(
            warehouse_profile_id, status_filter=status_filter
        )
        return _no_cache_response(
            {
                "success": True,
                "data": products,
            },
            status.HTTP_200_OK,
        )

    except Exception as exc:
        logger.exception("Error listing warehouse encoder products: %s", exc)
        payload = {
            "success": False,
            "message": "An unexpected error occurred while retrieving products.",
        }
        if settings.DEBUG:
            payload["debug"] = f"{exc.__class__.__name__}: {exc}"
        return _no_cache_response(payload, status.HTTP_500_INTERNAL_SERVER_ERROR)


def _create_product(request, warehouse_profile_id):
    """Create a manual active warehouse product."""
    saved_uploaded_path = None
    try:
        data = request.data

        product_image = None
        if "product_image" in request.FILES:
            saved_uploaded_path = save_warehouse_product_image_file(
                request.FILES["product_image"],
                warehouse_profile_id,
            )
            product_image = saved_uploaded_path
        elif "product_image" in data:
            product_image = data.get("product_image")

        created = create_manual_warehouse_product(
            warehouse_profile_id=warehouse_profile_id,
            supplier_profile_id=data.get("supplier_profile_id"),
            warehouse_nongrainrise_supplier_contact_id=data.get(
                "warehouse_nongrainrise_supplier_contact_id"
            ),
            product_name=data.get("product_name"),
            stock_quantity=data.get("stock_quantity"),
            product_description=data.get("product_description"),
            product_image=product_image,
            order_date=data.get("order_date"),
            arrival_date=data.get("arrival_date"),
            expiry_date=data.get("expiry_date"),
            unit_cost=data.get("unit_cost"),
            shelf_location=data.get("shelf_location"),
        )

        return _no_cache_response(
            {
                "success": True,
                "data": created,
                "message": "Product created successfully.",
            },
            status.HTTP_201_CREATED,
        )

    except ValueError as exc:
        if saved_uploaded_path:
            delete_warehouse_product_image_file(saved_uploaded_path)
        return _no_cache_response(
            {
                "success": False,
                "message": str(exc),
            },
            status.HTTP_400_BAD_REQUEST,
        )

    except Exception as exc:
        if saved_uploaded_path:
            delete_warehouse_product_image_file(saved_uploaded_path)
        logger.exception("Error creating manual warehouse product: %s", exc)
        payload = {
            "success": False,
            "message": "An unexpected error occurred while creating the product.",
        }
        if settings.DEBUG:
            payload["debug"] = f"{exc.__class__.__name__}: {exc}"
        return _no_cache_response(payload, status.HTTP_500_INTERNAL_SERVER_ERROR)


# ============================================================
# PRODUCT DETAIL (GET, PATCH, DELETE)
# ============================================================

@api_view(["GET", "PATCH", "DELETE"])
@warehouse_encoder_required
def product_detail_view(request, product_id):
    """
    GET    /api/warehouse/encoder/stock-management/products/<int:product_id>/
    PATCH  /api/warehouse/encoder/stock-management/products/<int:product_id>/
    DELETE /api/warehouse/encoder/stock-management/products/<int:product_id>/
    """
    warehouse_profile_id = request.grainrise_warehouse_profile_id

    if request.method == "GET":
        return _get_product_detail(warehouse_profile_id, product_id)
    if request.method == "PATCH":
        return _patch_product_detail(request, warehouse_profile_id, product_id)
    return _delete_product_detail(warehouse_profile_id, product_id)


def _get_product_detail(warehouse_profile_id, product_id):
    try:
        product = get_warehouse_encoder_product(warehouse_profile_id, product_id)
        if not product:
            return _no_cache_response(
                {
                    "success": False,
                    "message": "Product not found.",
                },
                status.HTTP_404_NOT_FOUND,
            )

        return _no_cache_response(
            {
                "success": True,
                "data": product,
            },
            status.HTTP_200_OK,
        )

    except Exception as exc:
        logger.exception("Error fetching warehouse product detail: %s", exc)
        payload = {
            "success": False,
            "message": "An unexpected error occurred while retrieving the product.",
        }
        if settings.DEBUG:
            payload["debug"] = f"{exc.__class__.__name__}: {exc}"
        return _no_cache_response(payload, status.HTTP_500_INTERNAL_SERVER_ERROR)


def _patch_product_detail(request, warehouse_profile_id, product_id):
    saved_uploaded_path = None
    try:
        data = dict(request.data)

        if "product_image" in request.FILES:
            saved_uploaded_path = save_warehouse_product_image_file(
                request.FILES["product_image"],
                warehouse_profile_id,
            )
            data["product_image"] = saved_uploaded_path

        patch_payload = {}
        for k, v in data.items():
            if isinstance(v, list) and len(v) == 1:
                patch_payload[k] = v[0]
            else:
                patch_payload[k] = v

        updated = update_active_warehouse_product(
            warehouse_profile_id=warehouse_profile_id,
            product_id=product_id,
            data=patch_payload,
        )

        return _no_cache_response(
            {
                "success": True,
                "data": updated,
                "message": "Product updated successfully.",
            },
            status.HTTP_200_OK,
        )

    except ValueError as exc:
        if saved_uploaded_path:
            delete_warehouse_product_image_file(saved_uploaded_path)
        msg = str(exc)
        if msg == "Product not found.":
            return _no_cache_response(
                {"success": False, "message": msg},
                status.HTTP_404_NOT_FOUND,
            )
        return _no_cache_response(
            {"success": False, "message": msg},
            status.HTTP_400_BAD_REQUEST,
        )

    except Exception as exc:
        if saved_uploaded_path:
            delete_warehouse_product_image_file(saved_uploaded_path)
        logger.exception("Error updating warehouse product: %s", exc)
        payload = {
            "success": False,
            "message": "An unexpected error occurred while updating the product.",
        }
        if settings.DEBUG:
            payload["debug"] = f"{exc.__class__.__name__}: {exc}"
        return _no_cache_response(payload, status.HTTP_500_INTERNAL_SERVER_ERROR)


def _delete_product_detail(warehouse_profile_id, product_id):
    try:
        result = delete_archived_warehouse_product(
            warehouse_profile_id=warehouse_profile_id,
            product_id=product_id,
        )

        return _no_cache_response(
            {
                "success": True,
                "data": result,
                "message": "Archived product permanently deleted.",
            },
            status.HTTP_200_OK,
        )

    except ValueError as exc:
        msg = str(exc)
        if msg == "Product not found.":
            return _no_cache_response(
                {"success": False, "message": msg},
                status.HTTP_404_NOT_FOUND,
            )
        return _no_cache_response(
            {"success": False, "message": msg},
            status.HTTP_400_BAD_REQUEST,
        )

    except Exception as exc:
        logger.exception("Error deleting archived warehouse product: %s", exc)
        payload = {
            "success": False,
            "message": "An unexpected error occurred while deleting the product.",
        }
        if settings.DEBUG:
            payload["debug"] = f"{exc.__class__.__name__}: {exc}"
        return _no_cache_response(payload, status.HTTP_500_INTERNAL_SERVER_ERROR)


# ============================================================
# ARCHIVE PRODUCT
# ============================================================

@api_view(["POST"])
@warehouse_encoder_required
def archive_product_view(request, product_id):
    """
    POST /api/warehouse/encoder/stock-management/products/<int:product_id>/archive/
    Body: { "reason": "..." }
    """
    warehouse_profile_id = request.grainrise_warehouse_profile_id
    try:
        reason = request.data.get("reason")
        if not reason or not str(reason).strip():
            return _no_cache_response(
                {
                    "success": False,
                    "message": "Archive reason is required.",
                },
                status.HTTP_400_BAD_REQUEST,
            )

        archived = archive_warehouse_product(
            warehouse_profile_id=warehouse_profile_id,
            product_id=product_id,
            reason=reason,
        )

        return _no_cache_response(
            {
                "success": True,
                "data": archived,
                "message": "Product archived successfully.",
            },
            status.HTTP_200_OK,
        )

    except ValueError as exc:
        msg = str(exc)
        if msg == "Product not found.":
            return _no_cache_response(
                {"success": False, "message": msg},
                status.HTTP_404_NOT_FOUND,
            )
        return _no_cache_response(
            {"success": False, "message": msg},
            status.HTTP_400_BAD_REQUEST,
        )

    except Exception as exc:
        logger.exception("Error archiving warehouse product: %s", exc)
        payload = {
            "success": False,
            "message": "An unexpected error occurred while archiving the product.",
        }
        if settings.DEBUG:
            payload["debug"] = f"{exc.__class__.__name__}: {exc}"
        return _no_cache_response(payload, status.HTTP_500_INTERNAL_SERVER_ERROR)


# ============================================================
# RESTORE PRODUCT
# ============================================================

@api_view(["POST"])
@warehouse_encoder_required
def restore_product_view(request, product_id):
    """
    POST /api/warehouse/encoder/stock-management/products/<int:product_id>/restore/
    Restores an archived product back to active status.
    """
    warehouse_profile_id = request.grainrise_warehouse_profile_id
    try:
        restored = restore_warehouse_product(
            warehouse_profile_id=warehouse_profile_id,
            product_id=product_id,
        )

        return _no_cache_response(
            {
                "success": True,
                "data": restored,
                "message": "Product restored successfully.",
            },
            status.HTTP_200_OK,
        )

    except ValueError as exc:
        msg = str(exc)
        if msg == "Product not found.":
            return _no_cache_response(
                {"success": False, "message": msg},
                status.HTTP_404_NOT_FOUND,
            )
        return _no_cache_response(
            {"success": False, "message": msg},
            status.HTTP_400_BAD_REQUEST,
        )

    except Exception as exc:
        logger.exception("Error restoring warehouse product: %s", exc)
        payload = {
            "success": False,
            "message": "An unexpected error occurred while restoring the product.",
        }
        if settings.DEBUG:
            payload["debug"] = f"{exc.__class__.__name__}: {exc}"
        return _no_cache_response(payload, status.HTTP_500_INTERNAL_SERVER_ERROR)


# ============================================================
# SUPPLIERS LIST
# ============================================================

@api_view(["GET"])
@warehouse_encoder_required
def suppliers_list_view(request):
    """
    GET /api/warehouse/encoder/stock-management/suppliers/
    Retrieves eligible registered GRAINRISE Millers and branch-owned
    Non-GRAINRISE external suppliers for the authenticated warehouse branch.
    """
    warehouse_profile_id = request.grainrise_warehouse_profile_id
    try:
        suppliers = list_warehouse_encoder_suppliers(warehouse_profile_id)
        return _no_cache_response(
            {
                "success": True,
                "data": suppliers,
            },
            status.HTTP_200_OK,
        )

    except Exception as exc:
        logger.exception("Error listing warehouse encoder suppliers: %s", exc)
        payload = {
            "success": False,
            "message": "An unexpected error occurred while retrieving suppliers.",
        }
        if settings.DEBUG:
            payload["debug"] = f"{exc.__class__.__name__}: {exc}"
        return _no_cache_response(payload, status.HTTP_500_INTERNAL_SERVER_ERROR)

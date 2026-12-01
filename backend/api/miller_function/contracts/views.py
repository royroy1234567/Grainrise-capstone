import logging

from django.conf import settings
from django.db import DatabaseError, IntegrityError

from rest_framework import status
from rest_framework.decorators import api_view, parser_classes
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from ..miller_auth import miller_manager_required

from .selectors import (
    get_miller_application_details,
    get_miller_bidding_details,
    get_miller_business_address,
    get_miller_contract_details,
    get_miller_posting_details,
    list_miller_biddings,
    list_miller_contracts,
    list_miller_postings,
    list_owned_miller_branches,
)
from .services import (
    approve_application,
    close_posting,
    create_posting,
    decline_application,
    edit_offer,
    edit_posting,
    request_contract_void,
    sign_contract,
    start_application_review,
    submit_offer,
    withdraw_offer,
)

logger = logging.getLogger(__name__)


# ============================================================
# RESPONSE HELPERS
# ============================================================

def _success(data=None, *, message=None, http_status=status.HTTP_200_OK):
    payload = {"success": True}
    if message is not None:
        payload["message"] = message
    if data is not None:
        payload["data"] = data
    return Response(payload, status=http_status)


def _not_found(message):
    return Response({"success": False, "message": message}, status=status.HTTP_404_NOT_FOUND)


def _handle_error(error):
    if isinstance(error, ValueError):
        return Response(
            {"success": False, "message": str(error)},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if isinstance(error, IntegrityError):
        logger.exception("Miller Contracts integrity error: %s", error)
        payload = {
            "success": False,
            "message": "The requested action conflicts with the current Contracts data.",
        }
        if settings.DEBUG:
            payload["debug"] = f"{error.__class__.__name__}: {error}"
        return Response(payload, status=status.HTTP_409_CONFLICT)

    if isinstance(error, DatabaseError):
        logger.exception("Miller Contracts database error: %s", error)
        payload = {
            "success": False,
            "message": "A database error occurred while processing the Contracts request.",
        }
        if settings.DEBUG:
            payload["debug"] = f"{error.__class__.__name__}: {error}"
        return Response(payload, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    logger.exception("Unexpected Miller Contracts error: %s", error)
    payload = {
        "success": False,
        "message": "Something went wrong while processing the Contracts request.",
    }
    if settings.DEBUG:
        payload["debug"] = f"{error.__class__.__name__}: {error}"
    return Response(payload, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


# ============================================================
# AUTHENTICATED MILLER CONTEXT HELPERS
# ============================================================

def _supplier_profile_id(request):
    supplier_id = getattr(request, "grainrise_supplier_profile_id", None)
    if supplier_id is None:
        raise ValueError("Authenticated Miller business profile was not resolved.")
    return supplier_id


def _miller_user_id(request):
    user_id = getattr(request, "grainrise_miller_id", None)
    if user_id is None:
        raise ValueError("Authenticated Miller account was not resolved.")
    return user_id


# ============================================================
# MILLER BUSINESS INFORMATION & BRANCHES
# ============================================================

@api_view(["GET"])
@miller_manager_required
def business_address(request):
    try:
        miller_user_id = _miller_user_id(request)
        requested_branch = request.query_params.get("supplier_profile_id") or request.query_params.get("branch_id")
        target_id = requested_branch if requested_branch else _supplier_profile_id(request)

        result = get_miller_business_address(
            supplier_profile_id=target_id,
            miller_user_id=miller_user_id,
        )
        if not result:
            return _not_found("Miller business address was not found or is unauthorized.")
        return _success(result)
    except Exception as exc:
        return _handle_error(exc)


@api_view(["GET"])
@miller_manager_required
def owned_branches(request):
    try:
        branches = list_owned_miller_branches(_miller_user_id(request))
        return _success(branches)
    except Exception as exc:
        return _handle_error(exc)


# ============================================================
# SEGMENT 1: BIDDING OFFERS
# ============================================================

@api_view(["GET"])
@miller_manager_required
def bidding_offers(request):
    try:
        rows = list_miller_biddings(
            supplier_profile_id=_supplier_profile_id(request),
            miller_user_id=_miller_user_id(request),
            branch_id=request.query_params.get("branch_id", ""),
            search=request.query_params.get("search", ""),
            product_type=request.query_params.get("product_type", ""),
            rice_variety=request.query_params.get("rice_variety", ""),
            farmer_location=request.query_params.get("farmer_location", ""),
            bidding_status=(
                request.query_params.get("status")
                or request.query_params.get("bidding_status", "")
            ),
            bidding_deadline=request.query_params.get("bidding_deadline", ""),
            sort_by=request.query_params.get("sort_by", "newest"),
        )
        return _success(rows)
    except Exception as exc:
        return _handle_error(exc)


@api_view(["GET"])
@miller_manager_required
def bidding_details(request, bidding_id):
    try:
        data = get_miller_bidding_details(
            supplier_profile_id=_supplier_profile_id(request),
            bidding_id=bidding_id,
            miller_user_id=_miller_user_id(request),
        )
        if not data:
            return _not_found("Farmer bidding was not found or is unavailable.")
        return _success(data)
    except Exception as exc:
        return _handle_error(exc)


@api_view(["POST"])
@miller_manager_required
def bidding_submit_offer(request, bidding_id):
    try:
        result = submit_offer(
            supplier_profile_id=_supplier_profile_id(request),
            bidding_id=bidding_id,
            data=request.data,
            miller_user_id=_miller_user_id(request),
        )
        return _success(
            result,
            message="Offer submitted successfully.",
            http_status=status.HTTP_201_CREATED,
        )
    except Exception as exc:
        return _handle_error(exc)


@api_view(["PATCH", "PUT"])
@miller_manager_required
def offer_update(request, offer_id):
    try:
        result = edit_offer(
            supplier_profile_id=_supplier_profile_id(request),
            offer_id=offer_id,
            data=request.data,
            miller_user_id=_miller_user_id(request),
        )
        return _success(result, message="Offer updated successfully.")
    except Exception as exc:
        return _handle_error(exc)


@api_view(["POST"])
@miller_manager_required
def offer_withdraw(request, offer_id):
    try:
        result = withdraw_offer(
            supplier_profile_id=_supplier_profile_id(request),
            offer_id=offer_id,
            data=request.data,
            miller_user_id=_miller_user_id(request),
        )
        return _success(result, message="Offer withdrawn successfully.")
    except Exception as exc:
        return _handle_error(exc)


# ============================================================
# SEGMENT 2: POSTINGS & GROUPED FARMER APPLICATIONS
# ============================================================

@api_view(["GET", "POST"])
@parser_classes([JSONParser, MultiPartParser, FormParser])
@miller_manager_required
def postings(request):
    try:
        supplier_id = _supplier_profile_id(request)
        miller_uid = _miller_user_id(request)

        if request.method == "GET":
            rows = list_miller_postings(
                supplier_profile_id=supplier_id,
                miller_user_id=miller_uid,
                branch_id=request.query_params.get("branch_id", ""),
                search=request.query_params.get("search", ""),
                posting_status=(
                    request.query_params.get("status")
                    or request.query_params.get("posting_status", "")
                ),
                product_type=request.query_params.get("product_type", ""),
                rice_variety=request.query_params.get("rice_variety", ""),
                year=request.query_params.get("year", ""),
                month=request.query_params.get("month", ""),
                sort_by=request.query_params.get("sort_by", "newest"),
            )
            return _success(rows)

        result = create_posting(
            supplier_profile_id=supplier_id,
            data=request.data,
            miller_user_id=miller_uid,
            product_image_file=request.FILES.get("product_image"),
        )
        return _success(
            result,
            message="Procurement Posting created successfully.",
            http_status=status.HTTP_201_CREATED,
        )
    except Exception as exc:
        return _handle_error(exc)


@api_view(["GET", "PATCH", "PUT"])
@parser_classes([JSONParser, MultiPartParser, FormParser])
@miller_manager_required
def posting_details(request, posting_id):
    try:
        supplier_id = _supplier_profile_id(request)
        miller_uid = _miller_user_id(request)

        if request.method == "GET":
            data = get_miller_posting_details(
                supplier_profile_id=supplier_id,
                posting_id=posting_id,
                miller_user_id=miller_uid,
                search=request.query_params.get("search", ""),
                application_status=request.query_params.get("application_status", ""),
                farmer_location=request.query_params.get("farmer_location", ""),
                sort_by=request.query_params.get("sort_by", "newest"),
            )
            if not data:
                return _not_found("Posting was not found.")
            return _success(data)

        result = edit_posting(
            supplier_profile_id=supplier_id,
            posting_id=posting_id,
            data=request.data,
            miller_user_id=miller_uid,
            product_image_file=request.FILES.get("product_image"),
        )
        return _success(result, message="Posting updated successfully.")
    except Exception as exc:
        return _handle_error(exc)


@api_view(["POST"])
@miller_manager_required
def posting_close(request, posting_id):
    try:
        result = close_posting(
            supplier_profile_id=_supplier_profile_id(request),
            posting_id=posting_id,
            miller_user_id=_miller_user_id(request),
        )
        return _success(result, message="Posting closed successfully.")
    except Exception as exc:
        return _handle_error(exc)


@api_view(["GET"])
@miller_manager_required
def application_details(request, application_id):
    try:
        result = get_miller_application_details(
            supplier_profile_id=_supplier_profile_id(request),
            application_id=application_id,
            miller_user_id=_miller_user_id(request),
        )
        if not result:
            return _not_found("Farmer application was not found.")
        return _success({"application": result})
    except Exception as exc:
        return _handle_error(exc)


@api_view(["POST"])
@miller_manager_required
def application_start_review(request, application_id):
    try:
        result = start_application_review(
            supplier_profile_id=_supplier_profile_id(request),
            application_id=application_id,
            miller_user_id=_miller_user_id(request),
        )
        return _success(result, message="Application is now under review.")
    except Exception as exc:
        return _handle_error(exc)


@api_view(["POST"])
@miller_manager_required
def application_approve(request, application_id):
    try:
        result = approve_application(
            supplier_profile_id=_supplier_profile_id(request),
            application_id=application_id,
            data=request.data,
            miller_user_id=_miller_user_id(request),
        )
        return _success(
            {"contract": result},
            message="Farmer application approved and contract created successfully.",
        )
    except Exception as exc:
        return _handle_error(exc)


@api_view(["POST"])
@miller_manager_required
def application_decline(request, application_id):
    try:
        result = decline_application(
            supplier_profile_id=_supplier_profile_id(request),
            application_id=application_id,
            data=request.data,
            miller_user_id=_miller_user_id(request),
        )
        return _success(result, message="Farmer application declined.")
    except Exception as exc:
        return _handle_error(exc)


# ============================================================
# SEGMENT 3: CURRENT CONTRACTS
# ============================================================

@api_view(["GET"])
@miller_manager_required
def current_contracts(request):
    try:
        rows = list_miller_contracts(
            supplier_profile_id=_supplier_profile_id(request),
            miller_user_id=_miller_user_id(request),
            branch_id=request.query_params.get("branch_id", ""),
            search=request.query_params.get("search", ""),
            contract_status=(
                request.query_params.get("status")
                or request.query_params.get("contract_status", "")
            ),
            product_type=request.query_params.get("product_type", ""),
            rice_variety=request.query_params.get("rice_variety", ""),
            year=request.query_params.get("year", ""),
            month=request.query_params.get("month", ""),
            sort_by=request.query_params.get("sort_by", "newest"),
        )
        return _success(rows)
    except Exception as exc:
        return _handle_error(exc)


@api_view(["GET"])
@miller_manager_required
def current_contract_details(request, contract_id):
    try:
        result = get_miller_contract_details(
            supplier_profile_id=_supplier_profile_id(request),
            contract_id=contract_id,
            miller_user_id=_miller_user_id(request),
        )
        if not result:
            return _not_found("Contract was not found.")
        return _success({"contract": result})
    except Exception as exc:
        return _handle_error(exc)


@api_view(["POST"])
@miller_manager_required
def contract_sign(request, contract_id):
    try:
        result = sign_contract(
            supplier_profile_id=_supplier_profile_id(request),
            contract_id=contract_id,
            miller_signature_path=(
                request.data.get("miller_signature_path")
                or request.data.get("signature")
            ),
            miller_user_id=_miller_user_id(request),
        )
        return _success(result, message="Contract signed successfully.")
    except Exception as exc:
        return _handle_error(exc)


@api_view(["POST"])
@miller_manager_required
def contract_complete(request, contract_id):
    """
    Contract completion is initiated authoritatively by the Farmer via
    POST /api/farmer/contracts/current/<contract_id>/complete/, which
    automatically transfers the completed contract to Miller Procurement > Receivables.
    """
    return Response(
        {
            "success": False,
            "message": (
                "Contract completion is confirmed by the Farmer. Once the Farmer marks "
                "the contract as completed, it automatically transfers to Miller Procurement Receivables."
            ),
        },
        status=status.HTTP_400_BAD_REQUEST,
    )


@api_view(["POST"])
@miller_manager_required
def contract_void_request(request, contract_id):
    try:
        result = request_contract_void(
            supplier_profile_id=_supplier_profile_id(request),
            contract_id=contract_id,
            data=request.data,
            miller_user_id=_miller_user_id(request),
        )
        return _success(result, message="Void request submitted successfully.")
    except Exception as exc:
        return _handle_error(exc)

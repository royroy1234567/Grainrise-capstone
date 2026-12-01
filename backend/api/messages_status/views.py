"""
Unified REST API endpoints for `messages_status` (Mute/Unmute and Block/Unblock)
shared across all 7 GrainRise messaging interfaces.

Routes mounted at /api/messages/status/:
  GET  /api/messages/status/
  POST /api/messages/status/mute/
  POST /api/messages/status/unmute/
  POST /api/messages/status/block/
  POST /api/messages/status/unblock/
"""

import logging

from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response

from .services import (
    MessageStatusError,
    get_conversation_status,
    resolve_authenticated_actor,
    resolve_target_participant,
    set_block_status,
    set_mute_status,
    unset_block_status,
    unset_mute_status,
    validate_actor_target_relationship,
)

logger = logging.getLogger(__name__)


def _extract_params(request):
    source = request.query_params if request.method == "GET" else (request.data or {})
    return {
        "participant_type": source.get("participant_type"),
        "participant_id": source.get("participant_id"),
        "thread_id": source.get("thread_id"),
        "branch_id": source.get("branch_id") or source.get("supplier_profile_id") or source.get("warehouse_profile_id"),
        "duration_minutes": source.get("duration_minutes"),
    }


def _resolve_pair(request):
    params = _extract_params(request)
    # Authenticate actor BEFORE revealing whether target exists (prevents unauthenticated enumeration)
    actor_initial = resolve_authenticated_actor(
        request,
        requested_branch_id=params["branch_id"],
    )
    target = resolve_target_participant(
        participant_type=params["participant_type"],
        participant_id=params["participant_id"],
        thread_id=params["thread_id"],
    )
    # Re-resolve branch context for multi-branch managers when branch_id wasn't explicitly specified
    if actor_initial.role in ("miller_manager", "warehouse_manager") and not params["branch_id"]:
        actor = resolve_authenticated_actor(
            request,
            requested_branch_id=None,
            target=target,
        )
    else:
        actor = actor_initial
    return actor, target, params


def _error_response(exc: Exception):
    if isinstance(exc, MessageStatusError):
        return Response(
            {
                "success": False,
                "code": exc.code,
                "message": exc.message,
            },
            status=exc.status_code,
        )
    logger.exception("Unexpected error in messages_status view: %s", exc)
    return Response(
        {
            "success": False,
            "code": "INTERNAL_ERROR",
            "message": "Failed to update conversation status. Please try again.",
        },
        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
    )


@api_view(["GET"])
def conversation_status_view(request):
    """
    GET /api/messages/status/?thread_id=... (or participant_type=...&participant_id=...)
    Return Mute & Bidirectional Block state for the authenticated user and target participant.
    """
    try:
        actor, target, _ = _resolve_pair(request)
        validate_actor_target_relationship(actor, target)
        data = get_conversation_status(actor, target)
        return Response({"success": True, "data": data}, status=status.HTTP_200_OK)
    except Exception as exc:
        return _error_response(exc)


@api_view(["POST"])
def mute_conversation_view(request):
    """
    POST /api/messages/status/mute/
    Body: { thread_id | (participant_type, participant_id), duration_minutes, branch_id? }
    """
    try:
        actor, target, params = _resolve_pair(request)
        data = set_mute_status(actor, target, params["duration_minutes"])
        return Response(
            {
                "success": True,
                "message": "Conversation notifications muted.",
                "data": data,
            },
            status=status.HTTP_200_OK,
        )
    except Exception as exc:
        return _error_response(exc)


@api_view(["POST"])
def unmute_conversation_view(request):
    """
    POST /api/messages/status/unmute/
    Body: { thread_id | (participant_type, participant_id), branch_id? }
    """
    try:
        actor, target, _ = _resolve_pair(request)
        data = unset_mute_status(actor, target)
        return Response(
            {
                "success": True,
                "message": "Conversation notifications unmuted.",
                "data": data,
            },
            status=status.HTTP_200_OK,
        )
    except Exception as exc:
        return _error_response(exc)


@api_view(["POST"])
def block_conversation_view(request):
    """
    POST /api/messages/status/block/
    Body: { thread_id | (participant_type, participant_id), branch_id? }
    """
    try:
        actor, target, _ = _resolve_pair(request)
        data = set_block_status(actor, target)
        return Response(
            {
                "success": True,
                "message": "Conversation blocked.",
                "data": data,
            },
            status=status.HTTP_200_OK,
        )
    except Exception as exc:
        return _error_response(exc)


@api_view(["POST"])
def unblock_conversation_view(request):
    """
    POST /api/messages/status/unblock/
    Body: { thread_id | (participant_type, participant_id), branch_id? }
    """
    try:
        actor, target, _ = _resolve_pair(request)
        data = unset_block_status(actor, target)
        return Response(
            {
                "success": True,
                "message": "Conversation unblocked.",
                "data": data,
            },
            status=status.HTTP_200_OK,
        )
    except Exception as exc:
        return _error_response(exc)

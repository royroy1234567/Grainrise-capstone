"""
Centralized business logic for `messages_status` (Mute/Silent and Block/Unblock)
across all 7 GrainRise messaging interfaces.

Uses the existing approved `messages_status` MySQL 8.4 table without altering schema.

Identity rules:
- Setter identity is ALWAYS resolved server-side from the authenticated JWT/account.
  Frontend setter IDs are never trusted.
- Canonical participant keys match the generated columns in `messages_status`:
    - Farmer with farm_profile -> ("farm", farm_profile_id) -> "farm:<id>"
    - Retailer / plain User (or Farmer without farm_profile) -> ("user", user_id) -> "user:<id>"
    - Miller Manager / Branch Manager / Miller Driver -> ("supplier", supplier_profile_id) -> "supplier:<id>"
    - Warehouse Manager / Warehouse Driver -> ("warehouse", warehouse_profile_id) -> "warehouse:<id>"
- Both setter and affected resolution apply the exact same normalization so
  Farmer <-> Miller, Farmer <-> Warehouse, Retailer <-> Miller, Retailer <-> Warehouse,
  and Miller <-> Warehouse pairs always resolve symmetrically.
"""

from __future__ import annotations

import datetime
import logging
from dataclasses import dataclass, field
from typing import Iterable

from django.db import connection, transaction

logger = logging.getLogger(__name__)

VALID_STATUS_SILENT = "silent"
VALID_STATUS_BLOCKED = "blocked"
MAX_MUTE_DURATION_MINUTES = 525600  # 1 year upper sanity cap


class MessageStatusError(Exception):
    """Domain error with explicit HTTP status code and machine-readable code."""

    def __init__(self, message: str, status_code: int = 400, code: str = "INVALID_REQUEST"):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code


@dataclass
class ResolvedActor:
    kind: str  # "farm" | "user" | "supplier" | "warehouse"
    pk: int
    role: str  # farmer | retailer | miller_manager | miller_driver | warehouse_manager | warehouse_driver
    user_id: int | None = None
    owner_user_id: int | None = None
    driver_id: int | None = None
    supplier_ids: list[int] = field(default_factory=list)
    warehouse_ids: list[int] = field(default_factory=list)
    farm_profile_id: int | None = None

    @property
    def key(self) -> str:
        return f"{self.kind}:{int(self.pk)}"

    @property
    def lookup_keys(self) -> list[str]:
        """All canonical keys representing this actor for bidirectional checks."""
        keys = [self.key]
        if self.kind == "farm" and self.user_id:
            keys.append(f"user:{int(self.user_id)}")
        elif self.kind == "supplier":
            for sid in self.supplier_ids:
                k = f"supplier:{int(sid)}"
                if k not in keys:
                    keys.append(k)
        elif self.kind == "warehouse":
            for wid in self.warehouse_ids:
                k = f"warehouse:{int(wid)}"
                if k not in keys:
                    keys.append(k)
        return keys

    @property
    def ws_user_id(self) -> int | None:
        return self.user_id or self.owner_user_id

    @property
    def thread_id_for_counterpart(self) -> str:
        if self.kind == "supplier":
            return f"supplier_{int(self.pk)}"
        if self.kind == "warehouse":
            return f"warehouse_{int(self.pk)}"
        uid = self.user_id if self.user_id is not None else self.pk
        return f"user_{int(uid)}"


@dataclass
class ResolvedTarget:
    kind: str  # "farm" | "user" | "supplier" | "warehouse"
    pk: int
    participant_type: str  # normalized request type: supplier | warehouse | user | farm
    participant_id: int
    user_id: int | None = None  # owning users.user_id for WS delivery & self-check
    thread_id: str = ""

    @property
    def key(self) -> str:
        return f"{self.kind}:{int(self.pk)}"

    @property
    def lookup_keys(self) -> list[str]:
        keys = [self.key]
        if self.kind == "farm" and self.user_id:
            keys.append(f"user:{int(self.user_id)}")
        return keys


def _format_dt(dt) -> str | None:
    if not dt:
        return None
    if isinstance(dt, (datetime.datetime, datetime.date)):
        return dt.isoformat()
    return str(dt)


def _entity_columns(prefix: str, kind: str, pk: int) -> tuple[int | None, int | None, int | None, int | None]:
    """
    Map (kind, pk) to the 4 FK columns in `messages_status`:
    (farm_profile_id, user_id, supplier_profile_id, warehouse_profile_id).
    Guarantees exactly one column is non-NULL (satisfying chk_messages_status_*).
    """
    pk_int = int(pk)
    if kind == "farm":
        return (pk_int, None, None, None)
    if kind == "user":
        return (None, pk_int, None, None)
    if kind == "supplier":
        return (None, None, pk_int, None)
    if kind == "warehouse":
        return (None, None, None, pk_int)
    raise MessageStatusError(f"Unsupported {prefix} identity kind: {kind}", 400, "INVALID_IDENTITY")


def cleanup_expired_mutes(cursor=None) -> int:
    """
    Automatically delete expired mute ('silent') records using idx_messages_status_expiry.
    Returns number of deleted rows.
    """
    sql = """
        DELETE FROM messages_status
        WHERE status = 'silent'
          AND expires_at IS NOT NULL
          AND expires_at <= NOW()
    """
    if cursor is not None:
        cursor.execute(sql)
        return cursor.rowcount or 0
    with connection.cursor() as cur:
        cur.execute(sql)
        return cur.rowcount or 0


def _lookup_user_canonical(user_id: int, cursor=None) -> tuple[str, int, int]:
    """
    Resolve a `users.user_id` to its canonical (kind, pk, user_id).
    Farmers with a `farm_profile` always normalize to ("farm", farm_profile_id, user_id).
    """
    def _run(cur):
        cur.execute(
            """
            SELECT u.user_id, u.user_role, u.status, fp.farm_profile_id
            FROM users u
            LEFT JOIN farm_profile fp ON fp.user_id = u.user_id
            WHERE u.user_id = %s
            ORDER BY fp.farm_profile_id ASC
            LIMIT 1
            """,
            [int(user_id)],
        )
        return cur.fetchone()

    if cursor is not None:
        row = _run(cursor)
    else:
        with connection.cursor() as cur:
            row = _run(cur)

    if not row:
        raise MessageStatusError("Target user was not found.", 404, "PARTICIPANT_NOT_FOUND")

    uid, role, _status, farm_profile_id = row
    if str(role or "").strip().lower() == "farmer" and farm_profile_id is not None:
        return ("farm", int(farm_profile_id), int(uid))
    return ("user", int(uid), int(uid))


def resolve_user_keys(user_id: int, cursor=None) -> list[str]:
    """Return canonical + fallback keys for a given users.user_id (non-raising)."""
    if not user_id:
        return []
    try:
        kind, pk, uid = _lookup_user_canonical(int(user_id), cursor=cursor)
        keys = [f"{kind}:{pk}"]
        if kind == "farm":
            keys.append(f"user:{uid}")
        return keys
    except MessageStatusError:
        return [f"user:{int(user_id)}"]


def _infer_manager_branch_for_target(
    *,
    role: str,
    owned_ids: list[int],
    target: ResolvedTarget | None,
    requested_branch_id: int | None,
    cursor,
) -> int:
    """
    Select the authoritative branch ID for a Miller or Warehouse Manager:
    1. If `requested_branch_id` is explicitly owned by this manager, use it.
    2. Else if the manager owns multiple branches and `target` is given, check the most
       recent message exchanged between any owned branch and `target`.
    3. Otherwise default to the earliest owned branch (owned_ids[0]).
    """
    if not owned_ids:
        raise MessageStatusError("No active business branch profile found for your account.", 403, "NO_BRANCH")

    if requested_branch_id is not None:
        try:
            req_int = int(requested_branch_id)
            if req_int in owned_ids:
                return req_int
        except (TypeError, ValueError):
            pass

    if len(owned_ids) > 1 and target is not None:
        placeholders = ",".join(["%s"] * len(owned_ids))
        if role == "miller_manager":
            if target.kind == "warehouse":
                cursor.execute(
                    f"""
                    SELECT COALESCE(
                        CASE WHEN sender_supplier_profile_id IN ({placeholders}) THEN sender_supplier_profile_id END,
                        CASE WHEN receiver_supplier_profile_id IN ({placeholders}) THEN receiver_supplier_profile_id END
                    ) AS branch_id
                    FROM messages
                    WHERE (sender_supplier_profile_id IN ({placeholders}) AND receiver_warehouse_profile_id = %s)
                       OR (receiver_supplier_profile_id IN ({placeholders}) AND sender_warehouse_profile_id = %s)
                    ORDER BY created_at DESC, message_id DESC
                    LIMIT 1
                    """,
                    [*owned_ids, *owned_ids, *owned_ids, target.pk, *owned_ids, target.pk],
                )
            elif target.kind == "supplier":
                cursor.execute(
                    f"""
                    SELECT COALESCE(
                        CASE WHEN sender_supplier_profile_id IN ({placeholders}) THEN sender_supplier_profile_id END,
                        CASE WHEN receiver_supplier_profile_id IN ({placeholders}) THEN receiver_supplier_profile_id END
                    ) AS branch_id
                    FROM messages
                    WHERE (sender_supplier_profile_id IN ({placeholders}) AND receiver_supplier_profile_id = %s)
                       OR (receiver_supplier_profile_id IN ({placeholders}) AND sender_supplier_profile_id = %s)
                    ORDER BY created_at DESC, message_id DESC
                    LIMIT 1
                    """,
                    [*owned_ids, *owned_ids, *owned_ids, target.pk, *owned_ids, target.pk],
                )
            elif target.user_id:
                cursor.execute(
                    f"""
                    SELECT COALESCE(
                        CASE WHEN sender_supplier_profile_id IN ({placeholders}) THEN sender_supplier_profile_id END,
                        CASE WHEN receiver_supplier_profile_id IN ({placeholders}) THEN receiver_supplier_profile_id END
                    ) AS branch_id
                    FROM messages
                    WHERE (sender_supplier_profile_id IN ({placeholders}) AND receiver_user_id = %s)
                       OR (receiver_supplier_profile_id IN ({placeholders}) AND sender_user_id = %s)
                    ORDER BY created_at DESC, message_id DESC
                    LIMIT 1
                    """,
                    [*owned_ids, *owned_ids, *owned_ids, target.user_id, *owned_ids, target.user_id],
                )
            else:
                return owned_ids[0]
            row = cursor.fetchone()
            if row and row[0] in owned_ids:
                return int(row[0])

        elif role == "warehouse_manager":
            if target.kind == "supplier":
                cursor.execute(
                    f"""
                    SELECT COALESCE(
                        CASE WHEN sender_warehouse_profile_id IN ({placeholders}) THEN sender_warehouse_profile_id END,
                        CASE WHEN receiver_warehouse_profile_id IN ({placeholders}) THEN receiver_warehouse_profile_id END
                    ) AS branch_id
                    FROM messages
                    WHERE (sender_warehouse_profile_id IN ({placeholders}) AND receiver_supplier_profile_id = %s)
                       OR (receiver_warehouse_profile_id IN ({placeholders}) AND sender_supplier_profile_id = %s)
                    ORDER BY created_at DESC, message_id DESC
                    LIMIT 1
                    """,
                    [*owned_ids, *owned_ids, *owned_ids, target.pk, *owned_ids, target.pk],
                )
            elif target.kind == "warehouse":
                cursor.execute(
                    f"""
                    SELECT COALESCE(
                        CASE WHEN sender_warehouse_profile_id IN ({placeholders}) THEN sender_warehouse_profile_id END,
                        CASE WHEN receiver_warehouse_profile_id IN ({placeholders}) THEN receiver_warehouse_profile_id END
                    ) AS branch_id
                    FROM messages
                    WHERE (sender_warehouse_profile_id IN ({placeholders}) AND receiver_warehouse_profile_id = %s)
                       OR (receiver_warehouse_profile_id IN ({placeholders}) AND sender_warehouse_profile_id = %s)
                    ORDER BY created_at DESC, message_id DESC
                    LIMIT 1
                    """,
                    [*owned_ids, *owned_ids, *owned_ids, target.pk, *owned_ids, target.pk],
                )
            elif target.user_id:
                cursor.execute(
                    f"""
                    SELECT COALESCE(
                        CASE WHEN sender_warehouse_profile_id IN ({placeholders}) THEN sender_warehouse_profile_id END,
                        CASE WHEN receiver_warehouse_profile_id IN ({placeholders}) THEN receiver_warehouse_profile_id END
                    ) AS branch_id
                    FROM messages
                    WHERE (sender_warehouse_profile_id IN ({placeholders}) AND receiver_user_id = %s)
                       OR (receiver_warehouse_profile_id IN ({placeholders}) AND sender_user_id = %s)
                    ORDER BY created_at DESC, message_id DESC
                    LIMIT 1
                    """,
                    [*owned_ids, *owned_ids, *owned_ids, target.user_id, *owned_ids, target.user_id],
                )
            else:
                return owned_ids[0]
            row = cursor.fetchone()
            if row and row[0] in owned_ids:
                return int(row[0])

    return int(owned_ids[0])


def resolve_target_participant(
    *,
    participant_type: str | None = None,
    participant_id=None,
    thread_id: str | None = None,
    cursor=None,
) -> ResolvedTarget:
    """
    Validate and resolve the affected participant from request parameters.
    Accepts either (participant_type, participant_id) or thread_id ('supplier_5', 'warehouse_3', 'user_9', 'farm_2').
    Also accepts driver-style aliases ('retailer' -> 'user', 'farmer' -> 'user').
    """
    ptype = (participant_type or "").strip().lower()
    pid = participant_id

    if thread_id and (not ptype or pid in (None, "")):
        parts = str(thread_id).strip().split("_", 1)
        if len(parts) == 2:
            ptype = parts[0].strip().lower()
            pid = parts[1].strip()

    # Friendly role aliases used by driver and contract UIs
    if ptype in ("retailer", "farmer"):
        ptype = "user"
    elif ptype == "miller":
        ptype = "supplier"

    if ptype not in ("supplier", "warehouse", "user", "farm"):
        raise MessageStatusError(
            "Valid participant_type (supplier, warehouse, user, or farm) is required.",
            400,
            "INVALID_PARTICIPANT_TYPE",
        )

    try:
        pid_int = int(pid)
        if pid_int <= 0:
            raise ValueError()
    except (TypeError, ValueError):
        raise MessageStatusError("Valid positive participant_id is required.", 400, "INVALID_PARTICIPANT_ID")

    def _resolve(cur) -> ResolvedTarget:
        if ptype == "supplier":
            cur.execute(
                "SELECT supplier_profile_id, user_id FROM supplier_profiles WHERE supplier_profile_id = %s LIMIT 1",
                [pid_int],
            )
            row = cur.fetchone()
            if not row:
                raise MessageStatusError("Target Miller / Supplier was not found.", 404, "PARTICIPANT_NOT_FOUND")
            return ResolvedTarget(
                kind="supplier",
                pk=int(row[0]),
                participant_type="supplier",
                participant_id=int(row[0]),
                user_id=int(row[1]) if row[1] is not None else None,
                thread_id=f"supplier_{int(row[0])}",
            )

        if ptype == "warehouse":
            cur.execute(
                "SELECT warehouse_profile_id, user_id FROM warehouse_profiles WHERE warehouse_profile_id = %s LIMIT 1",
                [pid_int],
            )
            row = cur.fetchone()
            if not row:
                raise MessageStatusError("Target Warehouse was not found.", 404, "PARTICIPANT_NOT_FOUND")
            return ResolvedTarget(
                kind="warehouse",
                pk=int(row[0]),
                participant_type="warehouse",
                participant_id=int(row[0]),
                user_id=int(row[1]) if row[1] is not None else None,
                thread_id=f"warehouse_{int(row[0])}",
            )

        if ptype == "farm":
            cur.execute(
                "SELECT farm_profile_id, user_id FROM farm_profile WHERE farm_profile_id = %s LIMIT 1",
                [pid_int],
            )
            row = cur.fetchone()
            if not row:
                raise MessageStatusError("Target Farmer profile was not found.", 404, "PARTICIPANT_NOT_FOUND")
            uid = int(row[1]) if row[1] is not None else None
            return ResolvedTarget(
                kind="farm",
                pk=int(row[0]),
                participant_type="farm",
                participant_id=int(row[0]),
                user_id=uid,
                thread_id=f"user_{uid}" if uid else f"farm_{int(row[0])}",
            )

        # ptype == "user"
        kind, pk, uid = _lookup_user_canonical(pid_int, cursor=cur)
        return ResolvedTarget(
            kind=kind,
            pk=pk,
            participant_type="user",
            participant_id=uid,
            user_id=uid,
            thread_id=f"user_{uid}",
        )

    if cursor is not None:
        return _resolve(cursor)
    with connection.cursor() as cur:
        return _resolve(cur)


def resolve_authenticated_actor(
    request,
    *,
    requested_branch_id=None,
    target: ResolvedTarget | None = None,
) -> ResolvedActor:
    """
    Resolve the authenticated messaging actor STRICTLY from the Bearer JWT & DB.
    Supports all 7 GrainRise messaging roles:
      1. Farmer
      2. Retailer
      3. Miller Manager
      4. Miller Branch Manager (same miller_manager auth or supplier_employee branch_manager)
      5. Miller Driver (supplier_employee driver)
      6. Warehouse Manager
      7. Warehouse Driver (warehouse_employee driver)

    Raises MessageStatusError(401/403) if unauthenticated or unauthorized.
    """
    from api.utils import authorization_payload
    from api.farmer_function.farmer_auth import get_authenticated_farmer
    from api.miller_function.miller_auth import get_authenticated_miller_manager
    from api.warehouse_function.warehouse_auth import (
        get_authenticated_warehouse_driver_user,
        get_authenticated_warehouse_manager,
    )
    from api.miller_employees_function.employee_auth import get_authenticated_miller_employee

    payload = authorization_payload(request)
    if not payload:
        raise MessageStatusError("Authentication required. Please sign in again.", 401, "UNAUTHORIZED")

    if payload.get("auth_source") and payload.get("auth_source") != "grainrise":
        raise MessageStatusError("Invalid authentication token.", 401, "UNAUTHORIZED")

    role = str(payload.get("role") or "").strip().lower()
    account_type = str(payload.get("account_type") or "").strip().lower()

    # 1. Miller Manager (also powers Miller Branch Manager contracts messaging)
    if role == "miller_manager":
        miller = get_authenticated_miller_manager(request)
        if not miller:
            raise MessageStatusError("Miller Manager authentication required.", 401, "UNAUTHORIZED")
        uid = int(miller["user_id"])
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT supplier_profile_id
                FROM supplier_profiles
                WHERE user_id = %s
                ORDER BY created_at ASC, supplier_profile_id ASC
                """,
                [uid],
            )
            owned_ids = [int(r[0]) for r in cursor.fetchall()]
            branch_id = _infer_manager_branch_for_target(
                role="miller_manager",
                owned_ids=owned_ids,
                target=target,
                requested_branch_id=requested_branch_id,
                cursor=cursor,
            )
        return ResolvedActor(
            kind="supplier",
            pk=branch_id,
            role="miller_manager",
            user_id=uid,
            owner_user_id=uid,
            supplier_ids=owned_ids,
        )

    # 2. Warehouse Manager
    if role == "warehouse_manager":
        wh = get_authenticated_warehouse_manager(request)
        if not wh:
            raise MessageStatusError("Warehouse Manager authentication required.", 401, "UNAUTHORIZED")
        uid = int(wh["user_id"])
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT warehouse_profile_id
                FROM warehouse_profiles
                WHERE user_id = %s
                ORDER BY created_at ASC, warehouse_profile_id ASC
                """,
                [uid],
            )
            owned_ids = [int(r[0]) for r in cursor.fetchall()]
            if owned_ids:
                branch_id = _infer_manager_branch_for_target(
                    role="warehouse_manager",
                    owned_ids=owned_ids,
                    target=target,
                    requested_branch_id=requested_branch_id,
                    cursor=cursor,
                )
                return ResolvedActor(
                    kind="warehouse",
                    pk=branch_id,
                    role="warehouse_manager",
                    user_id=uid,
                    owner_user_id=uid,
                    warehouse_ids=owned_ids,
                )
        return ResolvedActor(kind="user", pk=uid, role="warehouse_manager", user_id=uid, owner_user_id=uid)

    # 3. Farmer
    if role == "farmer":
        farmer = get_authenticated_farmer(request)
        if not farmer:
            raise MessageStatusError("Farmer authentication required.", 401, "UNAUTHORIZED")
        uid = int(farmer["user_id"])
        fp_id = farmer.get("farm_profile_id")
        if fp_id is not None:
            return ResolvedActor(
                kind="farm",
                pk=int(fp_id),
                role="farmer",
                user_id=uid,
                owner_user_id=uid,
                farm_profile_id=int(fp_id),
            )
        return ResolvedActor(kind="user", pk=uid, role="farmer", user_id=uid, owner_user_id=uid)

    # 4. Retailer
    if role == "retailer":
        try:
            uid = int(payload.get("sub"))
        except (TypeError, ValueError):
            raise MessageStatusError("Invalid retailer identity.", 401, "UNAUTHORIZED")
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT user_id FROM users WHERE user_id = %s AND user_role = 'retailer' AND status = 'active' LIMIT 1",
                [uid],
            )
            if not cursor.fetchone():
                raise MessageStatusError("Retailer account is not active.", 403, "FORBIDDEN")
        return ResolvedActor(kind="user", pk=uid, role="retailer", user_id=uid, owner_user_id=uid)

    # 5. Miller Driver (or Supplier Branch Manager employee)
    if role == "supplier_employee" or account_type == "supplier_employee":
        emp = get_authenticated_miller_employee(request)
        if not emp:
            raise MessageStatusError("Active supplier employee authentication required.", 401, "UNAUTHORIZED")
        pos = str(emp.get("position") or "").strip().lower()
        if pos not in ("driver", "branch_manager", "branch manager", "manager"):
            raise MessageStatusError("Your role does not have access to messaging status controls.", 403, "FORBIDDEN")
        sp_id = int(emp["supplier_profile_id"])
        owner_uid = int(emp["owner_user_id"]) if emp.get("owner_user_id") is not None else None
        return ResolvedActor(
            kind="supplier",
            pk=sp_id,
            role="miller_driver" if pos == "driver" else "miller_branch_manager",
            user_id=None,
            owner_user_id=owner_uid,
            driver_id=int(emp["supplier_employee_id"]) if pos == "driver" else None,
            supplier_ids=[sp_id],
        )

    # 6. Warehouse Driver
    if role == "warehouse_employee" or account_type == "warehouse_employee":
        drv = get_authenticated_warehouse_driver_user(request)
        if not drv:
            raise MessageStatusError("Active warehouse driver authentication required.", 401, "UNAUTHORIZED")
        wh_id = int(drv["warehouse_profile_id"])
        owner_uid = int(drv["user_id"]) if drv.get("user_id") is not None else None
        return ResolvedActor(
            kind="warehouse",
            pk=wh_id,
            role="warehouse_driver",
            user_id=None,
            owner_user_id=owner_uid,
            driver_id=int(drv["driver_id"]),
            warehouse_ids=[wh_id],
        )

    raise MessageStatusError("Unauthorized messaging role.", 403, "FORBIDDEN")


def validate_actor_target_relationship(actor: ResolvedActor, target: ResolvedTarget, cursor=None) -> None:
    """
    Security validation:
    1. Reject self-muting / self-blocking (same canonical key or same owning user_id).
    2. For Drivers, validate target is a buyer in their assigned deliveries (active or historical)
       or has existing message history with their branch.
    3. For Retailers, validate target has an existing conversation or order relationship.
    """
    # Prevent self-targeting (including cross-branch same owner account)
    if actor.key == target.key:
        raise MessageStatusError("You cannot mute or block yourself.", 400, "SELF_ACTION_NOT_ALLOWED")

    if target.key in actor.lookup_keys:
        raise MessageStatusError("You cannot mute or block your own account or branch.", 400, "SELF_ACTION_NOT_ALLOWED")

    actor_owner = actor.user_id or actor.owner_user_id
    if actor_owner is not None and target.user_id is not None and int(actor_owner) == int(target.user_id):
        raise MessageStatusError("You cannot mute or block your own account.", 400, "SELF_ACTION_NOT_ALLOWED")

    def _validate(cur):
        if actor.role == "miller_driver" and actor.driver_id is not None:
            if target.kind == "warehouse":
                cur.execute(
                    """
                    SELECT 1
                    FROM miller_driver_assignment mda
                    INNER JOIN miller_online_customer moc ON moc.online_order_id = mda.online_order_id
                    INNER JOIN miller_vehicle_assignee mva
                        ON mva.vehicle_id = mda.delivery_vehicle_id
                       AND mva.driver_id = %s
                       AND mva.supplier_profile_id = %s
                    WHERE mda.supplier_profile_id = %s
                      AND moc.warehouse_buyer_id = %s
                    LIMIT 1
                    """,
                    [actor.driver_id, actor.pk, actor.pk, target.pk],
                )
            elif target.user_id:
                cur.execute(
                    """
                    SELECT 1
                    FROM miller_driver_assignment mda
                    INNER JOIN miller_online_customer moc ON moc.online_order_id = mda.online_order_id
                    INNER JOIN miller_vehicle_assignee mva
                        ON mva.vehicle_id = mda.delivery_vehicle_id
                       AND mva.driver_id = %s
                       AND mva.supplier_profile_id = %s
                    WHERE mda.supplier_profile_id = %s
                      AND moc.user_buyer_id = %s
                    LIMIT 1
                    """,
                    [actor.driver_id, actor.pk, actor.pk, target.user_id],
                )
            else:
                raise MessageStatusError("Participant does not belong to your driver conversations.", 403, "NOT_IN_CONVERSATION")

            if not cur.fetchone():
                raise MessageStatusError(
                    "Participant does not belong to your assigned delivery conversations.",
                    403,
                    "NOT_IN_CONVERSATION",
                )

        elif actor.role == "warehouse_driver" and actor.driver_id is not None:
            if not target.user_id:
                raise MessageStatusError("Participant does not belong to your driver conversations.", 403, "NOT_IN_CONVERSATION")
            cur.execute(
                """
                SELECT 1
                FROM warehouse_driver_assignment wda
                INNER JOIN warehouse_online_customer woc ON woc.online_order_id = wda.online_order_id
                INNER JOIN warehouse_vehicle_assignee wva
                    ON wva.vehicle_id = wda.delivery_vehicle_id
                   AND wva.driver_id = %s
                   AND wva.warehouse_profile_id = %s
                WHERE wda.warehouse_profile_id = %s
                  AND woc.retailer_buyer_id = %s
                LIMIT 1
                """,
                [actor.driver_id, actor.pk, actor.pk, target.user_id],
            )
            if not cur.fetchone():
                raise MessageStatusError(
                    "Participant does not belong to your assigned delivery conversations.",
                    403,
                    "NOT_IN_CONVERSATION",
                )

        elif actor.role == "retailer":
            uid = int(actor.user_id)
            if target.kind == "supplier":
                cur.execute(
                    """
                    SELECT 1 FROM messages
                    WHERE (sender_user_id = %s AND receiver_supplier_profile_id = %s)
                       OR (receiver_user_id = %s AND sender_supplier_profile_id = %s)
                    LIMIT 1
                    """,
                    [uid, target.pk, uid, target.pk],
                )
            elif target.kind == "warehouse":
                cur.execute(
                    """
                    SELECT 1 FROM messages
                    WHERE (sender_user_id = %s AND receiver_warehouse_profile_id = %s)
                       OR (receiver_user_id = %s AND sender_warehouse_profile_id = %s)
                    LIMIT 1
                    """,
                    [uid, target.pk, uid, target.pk],
                )
            elif target.user_id:
                cur.execute(
                    """
                    SELECT 1 FROM messages
                    WHERE (sender_user_id = %s AND receiver_user_id = %s)
                       OR (receiver_user_id = %s AND sender_user_id = %s)
                    LIMIT 1
                    """,
                    [uid, target.user_id, uid, target.user_id],
                )
            else:
                raise MessageStatusError("Participant does not belong to your conversations.", 403, "NOT_IN_CONVERSATION")

            if not cur.fetchone():
                raise MessageStatusError(
                    "This conversation does not exist or is not accessible to your account.",
                    403,
                    "NOT_IN_CONVERSATION",
                )

    if cursor is not None:
        _validate(cursor)
    else:
        with connection.cursor() as cur:
            _validate(cur)


# ============================================================================
# CORE STATUS QUERIES (BIDIRECTIONAL BLOCK + SETTER-ONLY MUTE)
# ============================================================================

def check_pair_blocked(
    actor_keys: Iterable[str],
    target_keys: Iterable[str],
    cursor=None,
) -> dict:
    """
    Bidirectional block check between two sets of participant keys.
    Returns:
      {
        "is_blocked": bool,
        "is_blocked_by_actor": bool,
        "is_blocked_by_target": bool,
      }
    """
    a_keys = list(dict.fromkeys(k for k in (actor_keys or []) if k))
    t_keys = list(dict.fromkeys(k for k in (target_keys or []) if k))
    if not a_keys or not t_keys:
        return {"is_blocked": False, "is_blocked_by_actor": False, "is_blocked_by_target": False}

    ph_a = ",".join(["%s"] * len(a_keys))
    ph_t = ",".join(["%s"] * len(t_keys))

    sql = f"""
        SELECT setter_key, affected_key
        FROM messages_status
        WHERE status = 'blocked'
          AND (
              (setter_key IN ({ph_a}) AND affected_key IN ({ph_t}))
              OR
              (setter_key IN ({ph_t}) AND affected_key IN ({ph_a}))
          )
    """
    params = [*a_keys, *t_keys, *t_keys, *a_keys]

    if cursor is not None:
        cursor.execute(sql, params)
        rows = cursor.fetchall()
    else:
        with connection.cursor() as cur:
            cur.execute(sql, params)
            rows = cur.fetchall()

    a_set = set(a_keys)
    t_set = set(t_keys)
    blocked_by_actor = False
    blocked_by_target = False

    for s_key, af_key in rows:
        if s_key in a_set and af_key in t_set:
            blocked_by_actor = True
        if s_key in t_set and af_key in a_set:
            blocked_by_target = True

    return {
        "is_blocked": blocked_by_actor or blocked_by_target,
        "is_blocked_by_actor": blocked_by_actor,
        "is_blocked_by_target": blocked_by_target,
    }


def build_blocked_send_response(block_info: dict) -> dict:
    """Standardized response payload when a send attempt is blocked."""
    if block_info.get("is_blocked_by_actor") and block_info.get("is_blocked_by_target"):
        msg = "You cannot send messages because both participants have blocked this conversation."
    elif block_info.get("is_blocked_by_actor"):
        msg = "You blocked this conversation. Unblock to send messages."
    else:
        msg = "You cannot send messages to this conversation because you have been blocked."

    return {
        "success": False,
        "blocked": True,
        "code": "CONVERSATION_BLOCKED",
        "message": msg,
        "is_blocked_by_me": bool(block_info.get("is_blocked_by_actor")),
        "is_blocked_by_other": bool(block_info.get("is_blocked_by_target")),
    }


def is_muted_for_recipient(
    recipient_keys: Iterable[str],
    sender_keys: Iterable[str],
    cursor=None,
    cleanup: bool = True,
) -> bool:
    """
    Check if the RECIPIENT has an active, non-expired mute ('silent') record
    targeting the SENDER.

    - Strictly evaluates `expires_at > NOW()` so expired mutes stop suppressing
      notifications immediately even before cleanup runs.
    - Never checks the reverse direction (sender's mute never affects recipient).
    """
    r_keys = list(dict.fromkeys(k for k in (recipient_keys or []) if k))
    s_keys = list(dict.fromkeys(k for k in (sender_keys or []) if k))
    if not r_keys or not s_keys:
        return False

    ph_r = ",".join(["%s"] * len(r_keys))
    ph_s = ",".join(["%s"] * len(s_keys))

    sql = f"""
        SELECT 1
        FROM messages_status
        WHERE status = 'silent'
          AND setter_key IN ({ph_r})
          AND affected_key IN ({ph_s})
          AND expires_at IS NOT NULL
          AND expires_at > NOW()
        LIMIT 1
    """
    params = [*r_keys, *s_keys]

    def _run(cur) -> bool:
        if cleanup:
            try:
                cleanup_expired_mutes(cursor=cur)
            except Exception:
                logger.debug("Non-fatal expired mute cleanup error", exc_info=True)
        cur.execute(sql, params)
        return cur.fetchone() is not None

    if cursor is not None:
        return _run(cursor)
    with connection.cursor() as cur:
        return _run(cur)


def get_active_statuses_for_actor_keys(
    actor_keys: Iterable[str],
    cursor=None,
) -> dict[str, dict]:
    """
    Bulk lookup of all active mute & bidirectional block statuses involving `actor_keys`.
    Returns a dict keyed by counterpart key (`supplier:5`, `warehouse:3`, `farm:12`, `user:9`) ->
      {
        "is_muted": bool,
        "mute_duration_minutes": int | None,
        "mute_expires_at": str | None,
        "is_blocked_by_me": bool,
        "is_blocked_by_other": bool,
        "is_blocked": bool,
      }
    Used by thread-list selectors to annotate threads with zero N+1 queries.
    """
    a_keys = list(dict.fromkeys(k for k in (actor_keys or []) if k))
    if not a_keys:
        return {}

    ph = ",".join(["%s"] * len(a_keys))
    sql = f"""
        SELECT setter_key, affected_key, status, duration_minutes, expires_at
        FROM messages_status
        WHERE (
            setter_key IN ({ph})
            AND (
                status = 'blocked'
                OR (status = 'silent' AND expires_at IS NOT NULL AND expires_at > NOW())
            )
        )
        OR (
            affected_key IN ({ph})
            AND status = 'blocked'
        )
    """

    def _run(cur):
        try:
            cleanup_expired_mutes(cursor=cur)
        except Exception:
            logger.debug("Non-fatal expired mute cleanup error", exc_info=True)
        cur.execute(sql, [*a_keys, *a_keys])
        return cur.fetchall()

    if cursor is not None:
        rows = _run(cursor)
    else:
        with connection.cursor() as cur:
            rows = _run(cur)

    a_set = set(a_keys)
    result: dict[str, dict] = {}

    def _entry(counterpart_key: str) -> dict:
        return result.setdefault(
            counterpart_key,
            {
                "is_muted": False,
                "mute_duration_minutes": None,
                "mute_expires_at": None,
                "is_blocked_by_me": False,
                "is_blocked_by_other": False,
                "is_blocked": False,
            },
        )

    for s_key, af_key, st, dur, exp in rows:
        if s_key in a_set:
            entry = _entry(af_key)
            if st == VALID_STATUS_SILENT:
                entry["is_muted"] = True
                entry["mute_duration_minutes"] = int(dur) if dur is not None else None
                entry["mute_expires_at"] = _format_dt(exp)
            elif st == VALID_STATUS_BLOCKED:
                entry["is_blocked_by_me"] = True
                entry["is_blocked"] = True
        elif af_key in a_set and st == VALID_STATUS_BLOCKED:
            entry = _entry(s_key)
            entry["is_blocked_by_other"] = True
            entry["is_blocked"] = True

    return result


def annotate_threads_with_status(
    actor_keys: Iterable[str],
    threads: list[dict],
) -> list[dict]:
    """
    Enrich a list of serialized thread dicts with live `messages_status` flags
    (`is_muted`, `mute_expires_at`, `is_blocked`, `is_blocked_by_me`, `is_blocked_by_other`).
    Always evaluates live expiry (`expires_at > NOW()`) and suppresses unread
    notification counts ONLY for muted threads of the setter.
    """
    if not threads or not actor_keys:
        return threads

    status_map = get_active_statuses_for_actor_keys(actor_keys)

    # Map any participant_type == "user" IDs to their canonical farm_profile_id in one bulk query
    user_ids = list({
        int(t["participant_id"])
        for t in threads
        if t.get("participant_type") == "user" and t.get("participant_id")
    })
    user_to_farm: dict[int, int] = {}
    if user_ids and status_map:
        ph = ",".join(["%s"] * len(user_ids))
        with connection.cursor() as cursor:
            cursor.execute(
                f"""
                SELECT user_id, MIN(farm_profile_id)
                FROM farm_profile
                WHERE user_id IN ({ph})
                GROUP BY user_id
                """,
                user_ids,
            )
            for uid, fpid in cursor.fetchall():
                if uid is not None and fpid is not None:
                    user_to_farm[int(uid)] = int(fpid)

    enriched = []
    for thread in threads:
        t = dict(thread)
        ptype = str(t.get("participant_type") or "").lower()
        pid = t.get("participant_id")
        candidate_keys = []
        if ptype == "supplier" and pid:
            candidate_keys.append(f"supplier:{int(pid)}")
        elif ptype == "warehouse" and pid:
            candidate_keys.append(f"warehouse:{int(pid)}")
        elif ptype == "user" and pid:
            pid_int = int(pid)
            if pid_int in user_to_farm:
                candidate_keys.append(f"farm:{user_to_farm[pid_int]}")
            candidate_keys.append(f"user:{pid_int}")

        merged = {
            "is_muted": False,
            "mute_duration_minutes": None,
            "mute_expires_at": None,
            "is_blocked_by_me": False,
            "is_blocked_by_other": False,
            "is_blocked": False,
        }
        for key in candidate_keys:
            st = status_map.get(key)
            if not st:
                continue
            if st["is_muted"]:
                merged["is_muted"] = True
                merged["mute_duration_minutes"] = st["mute_duration_minutes"]
                merged["mute_expires_at"] = st["mute_expires_at"]
            if st["is_blocked_by_me"]:
                merged["is_blocked_by_me"] = True
                merged["is_blocked"] = True
            if st["is_blocked_by_other"]:
                merged["is_blocked_by_other"] = True
                merged["is_blocked"] = True

        actual_unread = int(t.get("unread_count") or 0)
        t["is_muted"] = merged["is_muted"]
        t["notifications_suppressed"] = merged["is_muted"]
        t["mute_duration_minutes"] = merged["mute_duration_minutes"]
        t["mute_expires_at"] = merged["mute_expires_at"]
        t["is_blocked"] = merged["is_blocked"]
        t["is_blocked_by_me"] = merged["is_blocked_by_me"]
        t["is_blocked_by_other"] = merged["is_blocked_by_other"]
        # Preserve accurate unread_count (never mark as read or reset to 0 on mute);
        # expose notification_unread_count = 0 so notification alerts are suppressed for setter only.
        t["unread_count"] = actual_unread
        t["notification_unread_count"] = 0 if merged["is_muted"] else actual_unread
        enriched.append(t)

    return enriched


def get_conversation_status(actor: ResolvedActor, target: ResolvedTarget, cursor=None) -> dict:
    """
    Return the full Mute + Bidirectional Block status for (actor, target).
    Automatically cleans up expired mute records and evaluates `expires_at > NOW()`.
    """
    a_keys = actor.lookup_keys
    t_keys = target.lookup_keys

    ph_a = ",".join(["%s"] * len(a_keys))
    ph_t = ",".join(["%s"] * len(t_keys))

    sql = f"""
        SELECT setter_key, affected_key, status, duration_minutes, expires_at
        FROM messages_status
        WHERE (
            setter_key IN ({ph_a}) AND affected_key IN ({ph_t})
            AND (
                status = 'blocked'
                OR (status = 'silent' AND expires_at IS NOT NULL AND expires_at > NOW())
            )
        )
        OR (
            setter_key IN ({ph_t}) AND affected_key IN ({ph_a})
            AND status = 'blocked'
        )
    """
    params = [*a_keys, *t_keys, *t_keys, *a_keys]

    def _run(cur):
        cleanup_expired_mutes(cursor=cur)
        cur.execute(sql, params)
        return cur.fetchall()

    if cursor is not None:
        rows = _run(cursor)
    else:
        with connection.cursor() as cur:
            rows = _run(cur)

    a_set = set(a_keys)
    t_set = set(t_keys)

    is_muted = False
    mute_duration_minutes = None
    mute_expires_at = None
    is_blocked_by_me = False
    is_blocked_by_other = False

    for s_key, af_key, st, dur, exp in rows:
        if s_key in a_set and af_key in t_set:
            if st == VALID_STATUS_SILENT:
                is_muted = True
                mute_duration_minutes = int(dur) if dur is not None else None
                mute_expires_at = _format_dt(exp)
            elif st == VALID_STATUS_BLOCKED:
                is_blocked_by_me = True
        elif s_key in t_set and af_key in a_set and st == VALID_STATUS_BLOCKED:
            is_blocked_by_other = True

    is_blocked = is_blocked_by_me or is_blocked_by_other
    return {
        "is_muted": is_muted,
        "mute_duration_minutes": mute_duration_minutes,
        "mute_expires_at": mute_expires_at,
        "is_blocked_by_me": is_blocked_by_me,
        "is_blocked_by_other": is_blocked_by_other,
        "is_blocked": is_blocked,
        "can_send": not is_blocked,
        "can_mute": not is_blocked,
        "can_unmute": (not is_blocked) and is_muted,
        "can_block": not is_blocked,
        "can_unblock": is_blocked_by_me,
    }


# ============================================================================
# MUTATIONS: MUTE / UNMUTE / BLOCK / UNBLOCK
# ============================================================================

def _notify_status_change_ws(actor: ResolvedActor, target: ResolvedTarget, *, include_target: bool) -> None:
    """
    Push real-time `conversation.status_changed` updates over WebSocket so active
    sessions immediately update composer lock / mute badges.
    - For Block/Unblock (`include_target=True`): notify both actor and target.
    - For Mute/Unmute (`include_target=False`): notify ONLY the setter.
    """
    def _emit():
        try:
            from api.realtime.broadcast import broadcast_conversation_status_changed

            actor_uid = actor.ws_user_id
            target_uid = target.user_id

            actor_status = get_conversation_status(actor, target)
            if actor_uid:
                broadcast_conversation_status_changed(
                    actor_uid,
                    {
                        "type": "conversation.status_changed",
                        "thread_id": target.thread_id,
                        "status": actor_status,
                    },
                )

            if include_target and target_uid and target_uid != actor_uid:
                # Build target's perspective of the same pair
                target_actor = ResolvedActor(
                    kind=target.kind,
                    pk=target.pk,
                    role="participant",
                    user_id=target.user_id,
                    owner_user_id=target.user_id,
                )
                actor_as_target = ResolvedTarget(
                    kind=actor.kind,
                    pk=actor.pk,
                    participant_type=actor.kind,
                    participant_id=actor.pk,
                    user_id=actor.ws_user_id,
                    thread_id=actor.thread_id_for_counterpart,
                )
                target_status = get_conversation_status(target_actor, actor_as_target)
                broadcast_conversation_status_changed(
                    target_uid,
                    {
                        "type": "conversation.status_changed",
                        "thread_id": actor.thread_id_for_counterpart,
                        "status": target_status,
                    },
                )
        except Exception:
            logger.exception("Failed to broadcast conversation.status_changed event")

    transaction.on_commit(_emit)


@transaction.atomic
def set_mute_status(actor: ResolvedActor, target: ResolvedTarget, duration_minutes) -> dict:
    """
    Create or update a 'silent' (mute) record for (actor -> target) with a positive duration.
    Handles duplicate & concurrent calls safely via ON DUPLICATE KEY UPDATE.
    """
    try:
        minutes = int(duration_minutes)
    except (TypeError, ValueError):
        raise MessageStatusError("Mute duration must be a positive integer (in minutes).", 400, "INVALID_DURATION")

    if minutes <= 0:
        raise MessageStatusError("Mute duration must be greater than 0 minutes.", 400, "INVALID_DURATION")

    if minutes > MAX_MUTE_DURATION_MINUTES:
        raise MessageStatusError(
            f"Mute duration cannot exceed {MAX_MUTE_DURATION_MINUTES} minutes.",
            400,
            "INVALID_DURATION",
        )

    s_farm, s_user, s_sup, s_wh = _entity_columns("setter", actor.kind, actor.pk)
    a_farm, a_user, a_sup, a_wh = _entity_columns("affected", target.kind, target.pk)

    with connection.cursor() as cursor:
        validate_actor_target_relationship(actor, target, cursor=cursor)
        cleanup_expired_mutes(cursor=cursor)

        # Reject muting while either participant has an active block
        block_info = check_pair_blocked(actor.lookup_keys, target.lookup_keys, cursor=cursor)
        if block_info["is_blocked"]:
            raise MessageStatusError(
                "Cannot mute notifications while this conversation is blocked.",
                403,
                "CONVERSATION_BLOCKED",
            )

        cursor.execute(
            """
            INSERT INTO messages_status (
                setter_farm_profile_id,
                setter_user_id,
                setter_supplier_profile_id,
                setter_warehouse_profile_id,
                affected_farm_profile_id,
                affected_user_id,
                affected_supplier_profile_id,
                affected_warehouse_profile_id,
                status,
                duration_minutes,
                expires_at,
                created_at
            ) VALUES (
                %s, %s, %s, %s,
                %s, %s, %s, %s,
                'silent',
                %s,
                DATE_ADD(NOW(), INTERVAL %s MINUTE),
                NOW()
            )
            ON DUPLICATE KEY UPDATE
                duration_minutes = VALUES(duration_minutes),
                expires_at = VALUES(expires_at)
            """,
            [
                s_farm, s_user, s_sup, s_wh,
                a_farm, a_user, a_sup, a_wh,
                minutes,
                minutes,
            ],
        )
        status_payload = get_conversation_status(actor, target, cursor=cursor)

    # Notify ONLY the setter (never leak mute status to the affected participant)
    _notify_status_change_ws(actor, target, include_target=False)
    return status_payload


@transaction.atomic
def unset_mute_status(actor: ResolvedActor, target: ResolvedTarget) -> dict:
    """
    Manual Unmute: delete ONLY the authenticated setter's 'silent' record for this target.
    Rejected while either participant has an active block.
    Never touches any record created by the other participant or any 'blocked' record.
    """
    a_keys = actor.lookup_keys
    t_keys = target.lookup_keys
    ph_a = ",".join(["%s"] * len(a_keys))
    ph_t = ",".join(["%s"] * len(t_keys))

    with connection.cursor() as cursor:
        validate_actor_target_relationship(actor, target, cursor=cursor)
        cleanup_expired_mutes(cursor=cursor)

        # Reject unmuting while either participant has an active block
        block_info = check_pair_blocked(actor.lookup_keys, target.lookup_keys, cursor=cursor)
        if block_info["is_blocked"]:
            raise MessageStatusError(
                "Cannot unmute notifications while this conversation is blocked.",
                403,
                "CONVERSATION_BLOCKED",
            )

        cursor.execute(
            f"""
            DELETE FROM messages_status
            WHERE status = 'silent'
              AND setter_key IN ({ph_a})
              AND affected_key IN ({ph_t})
            """,
            [*a_keys, *t_keys],
        )
        status_payload = get_conversation_status(actor, target, cursor=cursor)

    _notify_status_change_ws(actor, target, include_target=False)
    return status_payload


@transaction.atomic
def set_block_status(actor: ResolvedActor, target: ResolvedTarget) -> dict:
    """
    Create a 'blocked' record for (actor -> target) with duration_minutes = NULL and expires_at = NULL.
    Rejects any new Block attempt if either participant already has an active block.
    """
    s_farm, s_user, s_sup, s_wh = _entity_columns("setter", actor.kind, actor.pk)
    a_farm, a_user, a_sup, a_wh = _entity_columns("affected", target.kind, target.pk)

    with connection.cursor() as cursor:
        validate_actor_target_relationship(actor, target, cursor=cursor)
        cleanup_expired_mutes(cursor=cursor)

        # Reject any new Block attempt if either participant already has an active block
        block_info = check_pair_blocked(actor.lookup_keys, target.lookup_keys, cursor=cursor)
        if block_info["is_blocked"]:
            if block_info["is_blocked_by_actor"]:
                raise MessageStatusError(
                    "This conversation is already blocked.",
                    409,
                    "CONVERSATION_ALREADY_BLOCKED",
                )
            raise MessageStatusError(
                "Cannot block this user because this conversation is already blocked.",
                403,
                "CONVERSATION_ALREADY_BLOCKED",
            )

        cursor.execute(
            """
            INSERT INTO messages_status (
                setter_farm_profile_id,
                setter_user_id,
                setter_supplier_profile_id,
                setter_warehouse_profile_id,
                affected_farm_profile_id,
                affected_user_id,
                affected_supplier_profile_id,
                affected_warehouse_profile_id,
                status,
                duration_minutes,
                expires_at,
                created_at
            ) VALUES (
                %s, %s, %s, %s,
                %s, %s, %s, %s,
                'blocked',
                NULL,
                NULL,
                NOW()
            )
            ON DUPLICATE KEY UPDATE
                status = VALUES(status)
            """,
            [
                s_farm, s_user, s_sup, s_wh,
                a_farm, a_user, a_sup, a_wh,
            ],
        )
        status_payload = get_conversation_status(actor, target, cursor=cursor)

    # Broadcast to BOTH connected participants so active sessions enforce immediately
    _notify_status_change_ws(actor, target, include_target=True)
    return status_payload


@transaction.atomic
def unset_block_status(actor: ResolvedActor, target: ResolvedTarget) -> dict:
    """
    Manual Unblock: delete ONLY the authenticated setter's 'blocked' record for this target.
    Only the original setter of a block record may remove it; if the counterpart also
    independently blocked the setter, that counterpart block is preserved untouched.
    Existing mute settings and their expiration are preserved.
    """
    a_keys = actor.lookup_keys
    t_keys = target.lookup_keys
    ph_a = ",".join(["%s"] * len(a_keys))
    ph_t = ",".join(["%s"] * len(t_keys))

    with connection.cursor() as cursor:
        validate_actor_target_relationship(actor, target, cursor=cursor)
        cleanup_expired_mutes(cursor=cursor)

        # Only the original setter of a block record may remove their own block
        block_info = check_pair_blocked(actor.lookup_keys, target.lookup_keys, cursor=cursor)
        if not block_info["is_blocked_by_actor"]:
            if block_info["is_blocked_by_target"]:
                raise MessageStatusError(
                    "You cannot remove a block created by another participant.",
                    403,
                    "UNBLOCK_NOT_AUTHORIZED",
                )
            raise MessageStatusError(
                "You do not have an active block on this conversation.",
                400,
                "NOT_BLOCKED",
            )

        cursor.execute(
            f"""
            DELETE FROM messages_status
            WHERE status = 'blocked'
              AND setter_key IN ({ph_a})
              AND affected_key IN ({ph_t})
            """,
            [*a_keys, *t_keys],
        )
        status_payload = get_conversation_status(actor, target, cursor=cursor)

    _notify_status_change_ws(actor, target, include_target=True)
    return status_payload


# ============================================================================
# HELPER GUARD FUNCTIONS FOR SEND SERVICES & WEBSOCKETS
# ============================================================================

def check_send_blocked_for_user(
    *,
    sender_user_id: int,
    participant_type: str,
    participant_id: int,
    cursor=None,
) -> dict:
    """
    Bidirectional block check for Farmer / Retailer (sender identified by user_id).
    """
    sender_keys = resolve_user_keys(int(sender_user_id), cursor=cursor)
    target = resolve_target_participant(
        participant_type=participant_type,
        participant_id=participant_id,
        cursor=cursor,
    )
    return check_pair_blocked(sender_keys, target.lookup_keys, cursor=cursor)


def check_send_blocked_for_supplier(
    *,
    supplier_profile_ids: Iterable[int],
    participant_type: str,
    participant_id: int,
    cursor=None,
) -> dict:
    """
    Bidirectional block check for Miller Manager / Branch Manager / Miller Driver.
    """
    sender_keys = [f"supplier:{int(sid)}" for sid in (supplier_profile_ids or []) if sid]
    target = resolve_target_participant(
        participant_type=participant_type,
        participant_id=participant_id,
        cursor=cursor,
    )
    return check_pair_blocked(sender_keys, target.lookup_keys, cursor=cursor)


def check_send_blocked_for_warehouse(
    *,
    warehouse_profile_ids: Iterable[int],
    participant_type: str,
    participant_id: int,
    cursor=None,
) -> dict:
    """
    Bidirectional block check for Warehouse Manager / Warehouse Driver.
    """
    sender_keys = [f"warehouse:{int(wid)}" for wid in (warehouse_profile_ids or []) if wid]
    target = resolve_target_participant(
        participant_type=participant_type,
        participant_id=participant_id,
        cursor=cursor,
    )
    return check_pair_blocked(sender_keys, target.lookup_keys, cursor=cursor)


def check_realtime_blocked(identity: dict, thread_id: str, branch_id=None) -> dict:
    """
    Bidirectional block check used by WebSocket MessageConsumer (e.g. typing events).
    """
    if not identity or not thread_id:
        return {"is_blocked": False, "is_blocked_by_actor": False, "is_blocked_by_target": False}

    try:
        target = resolve_target_participant(thread_id=thread_id)
    except MessageStatusError:
        return {"is_blocked": False, "is_blocked_by_actor": False, "is_blocked_by_target": False}

    role = identity.get("role")
    uid = identity.get("user_id")
    actor_keys: list[str] = []

    if role == "miller_manager":
        s_ids = list(identity.get("supplier_ids") or [])
        if branch_id:
            try:
                b_int = int(branch_id)
                if b_int in s_ids:
                    s_ids = [b_int]
            except (TypeError, ValueError):
                pass
        actor_keys = [f"supplier:{int(sid)}" for sid in s_ids]
    elif role == "warehouse_manager":
        w_ids = list(identity.get("warehouse_ids") or [])
        if branch_id:
            try:
                b_int = int(branch_id)
                if b_int in w_ids:
                    w_ids = [b_int]
            except (TypeError, ValueError):
                pass
        actor_keys = [f"warehouse:{int(wid)}" for wid in w_ids]
    elif uid:
        actor_keys = resolve_user_keys(int(uid))

    return check_pair_blocked(actor_keys, target.lookup_keys)


def is_message_muted_for_recipient_row(
    *,
    recipient_identity: dict,
    message_core: tuple,
) -> bool:
    """
    Determine whether an incoming `messages` row should have its notification
    suppressed for `recipient_identity` ONLY.
    `message_core` = (s_sp, r_sp, s_u, r_u, s_wh, r_wh).
    """
    s_sp, r_sp, s_u, r_u, s_wh, r_wh = message_core
    role = recipient_identity.get("role")
    uid = recipient_identity.get("user_id")

    # Build recipient's setter keys
    recipient_keys: list[str] = []
    if role == "miller_manager":
        recipient_keys = [f"supplier:{int(sid)}" for sid in (recipient_identity.get("supplier_ids") or [])]
        if r_sp and f"supplier:{int(r_sp)}" not in recipient_keys:
            recipient_keys.append(f"supplier:{int(r_sp)}")
    elif role == "warehouse_manager":
        recipient_keys = [f"warehouse:{int(wid)}" for wid in (recipient_identity.get("warehouse_ids") or [])]
        if r_wh and f"warehouse:{int(r_wh)}" not in recipient_keys:
            recipient_keys.append(f"warehouse:{int(r_wh)}")
    elif uid:
        recipient_keys = resolve_user_keys(int(uid))

    # Build sender's affected keys
    sender_keys: list[str] = []
    if s_sp:
        sender_keys.append(f"supplier:{int(s_sp)}")
    if s_wh:
        sender_keys.append(f"warehouse:{int(s_wh)}")
    if not sender_keys and s_u:
        sender_keys = resolve_user_keys(int(s_u))
    elif s_u:
        # Also include canonical user/farm key if message had sender_user_id without profile match
        for k in resolve_user_keys(int(s_u)):
            if k not in sender_keys:
                sender_keys.append(k)

    if not recipient_keys or not sender_keys:
        return False

    return is_muted_for_recipient(recipient_keys, sender_keys, cleanup=True)

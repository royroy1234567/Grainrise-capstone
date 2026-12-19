import datetime
import logging
import math
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from zoneinfo import ZoneInfo

from django.db import connection, transaction
from django.utils import timezone

from .selectors import (
    get_warehouse_manager_order_detail,
    parse_order_ref,
    resolve_authorized_branch_ids,
)

logger = logging.getLogger("grainrise.warehouse_manager.order_approval.services")

PH_TZ = ZoneInfo("Asia/Manila")
MAX_DECLINE_REASON_LENGTH = 2000


class OrderApprovalError(Exception):
    """Base validation/business-rule error for Warehouse Manager Order Approval."""

    def __init__(self, message, field=None, errors=None):
        super().__init__(message)
        self.field = field
        self.errors = errors or ({field: message} if field else {})


class OrderNotFoundError(OrderApprovalError):
    """Raised when an order does not exist or is outside authorized branches."""


class InvalidOrderStateError(OrderApprovalError):
    """Raised when an action is attempted on a non-Requested order or duplicate approval."""


def _today_ph():
    return timezone.localtime(timezone.now(), PH_TZ).date()


def _format_kg(dec_val):
    if dec_val == dec_val.to_integral_value():
        return f"{int(dec_val):,}"
    return f"{dec_val:,.2f}"


def _parse_positive_order_quantity(raw_qty, field="ordered_quantity"):
    if raw_qty is None or isinstance(raw_qty, bool) or str(raw_qty).strip() == "":
        raise OrderApprovalError("Order quantity is required.", field=field)

    clean = str(raw_qty).strip().replace(",", "")
    try:
        dec = Decimal(clean)
    except (InvalidOperation, ValueError, TypeError):
        raise OrderApprovalError("Order quantity must be a valid number.", field=field)

    if not dec.is_finite() or not math.isfinite(float(dec)):
        raise OrderApprovalError("Order quantity must be a finite number.", field=field)

    if dec <= 0:
        raise OrderApprovalError("Order quantity must be greater than 0 kg.", field=field)

    exponent = dec.as_tuple().exponent
    if isinstance(exponent, int) and exponent < -2:
        raise OrderApprovalError(
            "Order quantity cannot have more than 2 decimal places.",
            field=field,
        )

    if dec > Decimal("999999999.99"):
        raise OrderApprovalError("Order quantity exceeds allowed maximum.", field=field)

    return dec.quantize(Decimal("0.01"))


def _parse_iso_date(raw_val, field_label, field_key):
    if raw_val is None or str(raw_val).strip() == "":
        raise OrderApprovalError(f"{field_label} is required.", field=field_key)
    if isinstance(raw_val, datetime.datetime):
        return raw_val.date()
    if isinstance(raw_val, datetime.date):
        return raw_val
    try:
        return datetime.date.fromisoformat(str(raw_val).strip()[:10])
    except Exception:
        raise OrderApprovalError(
            f"Invalid {field_label} format (YYYY-MM-DD required).",
            field=field_key,
        )


def _normalize_variant(name):
    return " ".join(str(name or "").strip().lower().split())


def _resolve_miller_product_fefo(
    cursor,
    *,
    supplier_profile_id,
    product_name,
    required_qty_dec,
    linked_miller_product_id=None,
    strict_for_approval=True,
):
    """
    Resolve an eligible active, non-expired `miller_products` batch for a
    registered GRAINRISE Miller under `FOR UPDATE` locking.

    Rules:
    - Exact normalized `product_name` match ONLY (never substitutes unrelated variants).
    - Excludes archived, unmilled, expired, and zero-stock rows.
    - Revalidates pre-linked `linked_miller_product_id` first if it belongs to the
      same supplier, matches the variant, is active/non-expired, has valid unit_cost > 0,
      and has `stock_quantity >= required_qty_dec`.
    - Otherwise selects the earliest-expiring (FEFO) single active batch whose
      `stock_quantity >= required_qty_dec` and `unit_cost > 0`.
    - Never splits a single purchase request across multiple online orders because
      `warehouse_purchase_requests.miller_online_order_id` is a single FK.
    - When `strict_for_approval=True`, raises a clear `OrderApprovalError` if no
      single valid matching batch can satisfy `required_qty_dec`.
    """
    today = _today_ph()
    norm_name = _normalize_variant(product_name)

    # Lock all exact-name active rows for this supplier in FEFO order
    cursor.execute(
        """
        SELECT
            product_id,
            product_code,
            product_name,
            stock_quantity,
            unit_cost,
            expiry_date,
            status
        FROM miller_products
        WHERE supplier_profile_id = %s
          AND LOWER(TRIM(product_name)) = %s
        ORDER BY
            CASE WHEN expiry_date IS NULL THEN 1 ELSE 0 END ASC,
            expiry_date ASC,
            product_id ASC
        FOR UPDATE
        """,
        [int(supplier_profile_id), norm_name],
    )
    all_matching_rows = cursor.fetchall()

    # Also check pre-linked miller_product_id if it had a different ID not in the list
    linked_row = None
    if linked_miller_product_id is not None:
        for r in all_matching_rows:
            if int(r[0]) == int(linked_miller_product_id):
                linked_row = r
                break
        if linked_row is None:
            cursor.execute(
                """
                SELECT
                    product_id,
                    product_code,
                    product_name,
                    stock_quantity,
                    unit_cost,
                    expiry_date,
                    status
                FROM miller_products
                WHERE product_id = %s
                  AND supplier_profile_id = %s
                FOR UPDATE
                """,
                [int(linked_miller_product_id), int(supplier_profile_id)],
            )
            fetched_linked = cursor.fetchone()
            if fetched_linked and _normalize_variant(fetched_linked[2]) == norm_name:
                linked_row = fetched_linked

    def _is_row_usable(r):
        st = str(r[6] or "").strip().lower()
        if st != "active":
            return False
        exp = r[5]
        if isinstance(exp, datetime.datetime):
            exp = exp.date()
        if exp is not None and exp < today:
            return False
        qty = Decimal(str(r[3] if r[3] is not None else "0"))
        return qty > 0

    usable_rows = [r for r in all_matching_rows if _is_row_usable(r)]

    # 1. Check pre-linked miller_product_id first if usable and satisfies quantity + price
    if linked_row is not None and _is_row_usable(linked_row):
        l_qty = Decimal(str(linked_row[3] or "0"))
        l_cost = Decimal(str(linked_row[4] if linked_row[4] is not None else "0"))
        if l_qty >= required_qty_dec and (not strict_for_approval or l_cost > 0):
            return {
                "product_id": int(linked_row[0]),
                "product_code": linked_row[1] or "",
                "product_name": str(linked_row[2] or product_name).strip(),
                "stock_quantity": l_qty,
                "unit_cost": l_cost,
                "expiry_date": linked_row[5],
            }

    # 2. FEFO scan across usable active non-expired batches
    for r in usable_rows:
        r_qty = Decimal(str(r[3] or "0"))
        r_cost = Decimal(str(r[4] if r[4] is not None else "0"))
        if r_qty >= required_qty_dec and (not strict_for_approval or r_cost > 0):
            return {
                "product_id": int(r[0]),
                "product_code": r[1] or "",
                "product_name": str(r[2] or product_name).strip(),
                "stock_quantity": r_qty,
                "unit_cost": r_cost,
                "expiry_date": r[5],
            }

    # 3. Unable to satisfy with a single valid batch — report exact reason
    if not all_matching_rows:
        if not strict_for_approval:
            return None
        raise OrderApprovalError(
            f"Approval blocked: the selected registered GRAINRISE Miller has no active "
            f"milled-rice inventory listing matching '{product_name}'.",
            field="miller_product_id",
        )

    if not usable_rows:
        raise OrderApprovalError(
            f"The selected registered GRAINRISE Miller currently has no active, non-expired "
            f"available stock for '{product_name}'.",
            field="ordered_quantity",
        )

    max_single_batch = max(Decimal(str(r[3] or "0")) for r in usable_rows)
    total_across_batches = sum(Decimal(str(r[3] or "0")) for r in usable_rows)

    if max_single_batch >= required_qty_dec and strict_for_approval:
        raise OrderApprovalError(
            f"Matching Miller inventory for '{product_name}' does not have a valid positive unit price configured.",
            field="miller_product_id",
        )

    if len(usable_rows) > 1 and total_across_batches >= required_qty_dec:
        raise OrderApprovalError(
            f"Order quantity ({_format_kg(required_qty_dec)} kg) cannot be fulfilled from a single Miller "
            f"inventory batch (largest single active batch: {_format_kg(max_single_batch)} kg; "
            f"combined across {len(usable_rows)} batches: {_format_kg(total_across_batches)} kg). "
            f"Please adjust the order quantity to fit an available batch or wait for restocking.",
            field="ordered_quantity",
        )

    raise OrderApprovalError(
        f"Order quantity ({_format_kg(required_qty_dec)} kg) exceeds available Miller stock "
        f"({_format_kg(max_single_batch)} kg) for '{product_name}'.",
        field="ordered_quantity",
    )


def _insert_warehouse_notification(
    cursor,
    *,
    warehouse_profile_id,
    employee_type,
    title,
    content,
    action_url,
):
    cursor.execute(
        """
        INSERT INTO warehouse_employee_notifications (
            warehouse_profile_id,
            employee_type,
            notification_title,
            notification_content,
            action_url,
            created_at,
            status,
            seen_by_employee_id,
            seen_at
        ) VALUES (%s, %s, %s, %s, %s, CURRENT_TIMESTAMP, 'unseen', NULL, NULL)
        """,
        [
            int(warehouse_profile_id),
            str(employee_type).strip().lower(),
            str(title).strip(),
            str(content).strip(),
            str(action_url).strip(),
        ],
    )


def _insert_miller_sales_online_order_notification(
    cursor,
    *,
    supplier_profile_id,
    batch_no,
    product_name,
    ordered_qty_dec,
    warehouse_business_name,
):
    """
    Insert a Miller Sales notification into `miller_employee_notifications`
    matching the exact canonical title, content format, and action URL used by
    `miller_sales/notifications/services.py` (`sync_sales_activity_notifications`)
    so Miller Sales receives an immediate alert without later duplication.
    """
    qty_fmt = _format_kg(ordered_qty_dec)
    content = (
        f"New online order {batch_no} for {product_name} ({qty_fmt} kg) "
        f"received from {warehouse_business_name}."
    )
    cursor.execute(
        """
        INSERT INTO miller_employee_notifications (
            supplier_profile_id,
            employee_type,
            notification_title,
            notification_content,
            action_url,
            created_at,
            status,
            seen_by_employee_id,
            seen_at
        ) VALUES (%s, 'sales', %s, %s, %s, CURRENT_TIMESTAMP, 'unseen', NULL, NULL)
        """,
        [
            int(supplier_profile_id),
            "New Online Order",
            content,
            "/miller-sales/online-orders",
        ],
    )


def edit_warehouse_manager_order(
    *,
    manager_user_id,
    order_ref,
    ordered_quantity,
    expected_arrival_date,
    target_arrival_date,
    required_by_date,
):
    """
    Edit allowed fields of a Requested Warehouse purchase request atomically:
    - warehouse_purchase_requests.ordered_quantity
    - warehouse_purchase_requests.expected_arrival_date
    - warehouse_inbound_date_requirements.target_arrival_date
    - warehouse_inbound_date_requirements.required_by_date
    - warehouse_inbound_date_requirements.adjusted_by_user_id = manager_user_id
    """
    try:
        source_type, pr_id = parse_order_ref(order_ref)
    except ValueError as exc:
        raise OrderNotFoundError("Order not found or access denied.") from exc

    if source_type != "purchase_request":
        raise InvalidOrderStateError("Only requested purchase orders can be edited.")

    authorized_branch_ids, _branches = resolve_authorized_branch_ids(manager_user_id)
    if not authorized_branch_ids:
        raise OrderNotFoundError("Order not found or access denied.")

    qty_val = _parse_positive_order_quantity(ordered_quantity, field="ordered_quantity")
    exp_date = _parse_iso_date(expected_arrival_date, "Expected Arrival Date", "expected_arrival_date")
    tgt_date = _parse_iso_date(target_arrival_date, "Target Arrival Date", "target_arrival_date")
    req_date = _parse_iso_date(required_by_date, "Required By Date", "required_by_date")

    today = _today_ph()
    min_arrival = today + datetime.timedelta(days=3)
    if exp_date < min_arrival:
        raise OrderApprovalError(
            f"Expected Arrival Date must be at least 3 days from today ({min_arrival.isoformat()} or later).",
            field="expected_arrival_date",
        )
    if tgt_date < min_arrival:
        raise OrderApprovalError(
            f"Target Arrival Date must be at least 3 days from today ({min_arrival.isoformat()} or later).",
            field="target_arrival_date",
        )
    min_required = tgt_date + datetime.timedelta(days=4)
    if req_date < min_required:
        raise OrderApprovalError(
            f"Required By Date must be at least 4 days after Target Arrival Date ({min_required.isoformat()} or later).",
            field="required_by_date",
        )

    placeholders = ", ".join(["%s"] * len(authorized_branch_ids))

    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute(
                f"""
                SELECT
                    purchase_request_id,
                    warehouse_profile_id,
                    requested_by_employee_id,
                    supplier_profile_id,
                    miller_product_id,
                    miller_online_order_id,
                    product_name,
                    status
                FROM warehouse_purchase_requests
                WHERE purchase_request_id = %s
                  AND warehouse_profile_id IN ({placeholders})
                FOR UPDATE
                """,
                [pr_id, *authorized_branch_ids],
            )
            row = cursor.fetchone()
            if not row:
                raise OrderNotFoundError("Order not found or access denied.")

            wh_profile_id = int(row[1])
            requested_by_emp_id = int(row[2])
            supplier_profile_id = row[3]
            miller_product_id = row[4]
            linked_online_order_id = row[5]
            product_name = str(row[6] or "").strip()
            current_status = str(row[7] or "").strip().lower()

            if current_status != "requested" or linked_online_order_id is not None:
                raise InvalidOrderStateError(
                    f"Only requested orders can be edited. Current status is '{current_status}'."
                )

            # Revalidate live registered Miller stock availability when catalog rows exist
            if supplier_profile_id is not None:
                _resolve_miller_product_fefo(
                    cursor,
                    supplier_profile_id=supplier_profile_id,
                    product_name=product_name,
                    required_qty_dec=qty_val,
                    linked_miller_product_id=miller_product_id,
                    strict_for_approval=False,
                )

            cursor.execute(
                """
                UPDATE warehouse_purchase_requests
                SET ordered_quantity = %s,
                    expected_arrival_date = %s,
                    updated_at = CURRENT_TIMESTAMP
                WHERE purchase_request_id = %s
                  AND warehouse_profile_id = %s
                  AND LOWER(TRIM(status)) = 'requested'
                """,
                [qty_val, exp_date, pr_id, wh_profile_id],
            )
            if cursor.rowcount == 0:
                raise InvalidOrderStateError("Only requested orders can be edited.")

            cursor.execute(
                """
                UPDATE warehouse_inbound_date_requirements
                SET target_arrival_date = %s,
                    required_by_date = %s,
                    adjusted_by_user_id = %s,
                    updated_at = CURRENT_TIMESTAMP
                WHERE purchase_request_id = %s
                  AND warehouse_profile_id = %s
                """,
                [tgt_date, req_date, int(manager_user_id), pr_id, wh_profile_id],
            )
            if cursor.rowcount == 0:
                cursor.execute(
                    """
                    INSERT INTO warehouse_inbound_date_requirements (
                        purchase_request_id,
                        online_order_id,
                        warehouse_profile_id,
                        set_by_employee_id,
                        adjusted_by_user_id,
                        target_arrival_date,
                        required_by_date
                    ) VALUES (%s, NULL, %s, %s, %s, %s, %s)
                    """,
                    [pr_id, wh_profile_id, requested_by_emp_id, int(manager_user_id), tgt_date, req_date],
                )

    return get_warehouse_manager_order_detail(manager_user_id, str(pr_id))


def decline_warehouse_manager_order(*, manager_user_id, order_ref, reason):
    """
    Decline a Requested Warehouse purchase request in ONE atomic transaction:
    - Verify Manager branch authorization & lock request (`FOR UPDATE`).
    - Confirm status == 'requested' and not already linked to an online order.
    - Insert reason into `warehouse_inbound_declined_reason`.
    - Update `warehouse_purchase_requests.status = 'declined'`.
    - Insert Encoder notification (`employee_type = 'encoder'`,
      `action_url = '/warehouse-encoder/orders'`). Do NOT notify Procurement.
    """
    try:
        source_type, pr_id = parse_order_ref(order_ref)
    except ValueError as exc:
        raise OrderNotFoundError("Order not found or access denied.") from exc

    if source_type != "purchase_request":
        raise InvalidOrderStateError("Only requested purchase orders can be declined.")

    clean_reason = str(reason or "").strip()
    if not clean_reason:
        raise OrderApprovalError("Declining reason is required and cannot be empty.", field="reason")
    if len(clean_reason) > MAX_DECLINE_REASON_LENGTH:
        raise OrderApprovalError(
            f"Declining reason must not exceed {MAX_DECLINE_REASON_LENGTH} characters.",
            field="reason",
        )

    authorized_branch_ids, _branches = resolve_authorized_branch_ids(manager_user_id)
    if not authorized_branch_ids:
        raise OrderNotFoundError("Order not found or access denied.")

    placeholders = ", ".join(["%s"] * len(authorized_branch_ids))

    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute(
                f"""
                SELECT
                    purchase_request_id,
                    warehouse_profile_id,
                    product_name,
                    ordered_quantity,
                    status,
                    miller_online_order_id
                FROM warehouse_purchase_requests
                WHERE purchase_request_id = %s
                  AND warehouse_profile_id IN ({placeholders})
                FOR UPDATE
                """,
                [pr_id, *authorized_branch_ids],
            )
            row = cursor.fetchone()
            if not row:
                raise OrderNotFoundError("Order not found or access denied.")

            wh_profile_id = int(row[1])
            product_name = str(row[2] or "Product").strip()
            ordered_qty_dec = Decimal(str(row[3] if row[3] is not None else "0"))
            current_status = str(row[4] or "").strip().lower()
            linked_online_order_id = row[5]

            if current_status != "requested" or linked_online_order_id is not None:
                raise InvalidOrderStateError(
                    f"Only requested orders can be declined. Current status is '{current_status}'."
                )

            cursor.execute(
                """
                INSERT INTO warehouse_inbound_declined_reason (
                    purchase_request_id,
                    online_order_id,
                    warehouse_profile_id,
                    reason,
                    created_at
                ) VALUES (%s, NULL, %s, %s, CURRENT_TIMESTAMP)
                ON DUPLICATE KEY UPDATE
                    reason = VALUES(reason),
                    created_at = VALUES(created_at)
                """,
                [pr_id, wh_profile_id, clean_reason],
            )

            cursor.execute(
                """
                UPDATE warehouse_purchase_requests
                SET status = 'declined',
                    updated_at = CURRENT_TIMESTAMP
                WHERE purchase_request_id = %s
                  AND warehouse_profile_id = %s
                  AND LOWER(TRIM(status)) = 'requested'
                """,
                [pr_id, wh_profile_id],
            )
            if cursor.rowcount == 0:
                raise InvalidOrderStateError("This order has already been processed.")

            qty_str = _format_kg(ordered_qty_dec)
            _insert_warehouse_notification(
                cursor,
                warehouse_profile_id=wh_profile_id,
                employee_type="encoder",
                title="Request Order Declined",
                content=(
                    f"Your request for {qty_str} kg of {product_name} was declined by the "
                    f"Warehouse Manager. Reason: {clean_reason}"
                ),
                action_url="/warehouse-encoder/orders",
            )

    return True


def approve_warehouse_manager_order(*, manager_user_id, order_ref):
    """
    Approve a Requested Warehouse purchase request in ONE atomic transaction.

    A. Registered GRAINRISE Miller (`supplier_profile_id IS NOT NULL`):
       - Locks purchase request & confirms `status == 'requested'` and `miller_online_order_id IS NULL`.
       - Validates registered Miller eligibility (`supplier_profiles` + active miller user).
       - Resolves exact matching active non-expired `miller_products` batch via FEFO (`FOR UPDATE`)
         with sufficient stock and positive `unit_cost` (without splitting across multiple orders
         or double-deducting stock — Miller Sales deducts stock upon approval to Logistics).
       - Inserts `miller_online_customer` row (`warehouse_buyer_id = wh_profile_id`, `status = 'Ordered'`).
       - Links `miller_online_order_id` and `miller_product_id` on `warehouse_purchase_requests`
         (and links `online_order_id` on date requirements and forecast support), sets `status = 'ordered'`.
       - Inserts Warehouse Encoder approval notification + Miller Sales `New Online Order` notification.
       - Does NOT create a premature Warehouse Procurement notification.

    B. Non-GRAINRISE Supplier (`warehouse_nongrainrise_supplier_contact_id IS NOT NULL`):
       - Locks purchase request & confirms `status == 'requested'`.
       - Validates active branch-owned external supplier contact.
       - Updates `warehouse_purchase_requests.status = 'ordered'` with `miller_online_order_id = NULL`.
       - Inserts Warehouse Encoder approval notification + Warehouse Procurement
         `New Approved Inbound Order` notification (`/warehouse-procurement/receiving-orders`).
    """
    try:
        source_type, pr_id = parse_order_ref(order_ref)
    except ValueError as exc:
        raise OrderNotFoundError("Order not found or access denied.") from exc

    if source_type != "purchase_request":
        raise InvalidOrderStateError("Only requested purchase orders can be approved.")

    authorized_branch_ids, _branches = resolve_authorized_branch_ids(manager_user_id)
    if not authorized_branch_ids:
        raise OrderNotFoundError("Order not found or access denied.")

    placeholders = ", ".join(["%s"] * len(authorized_branch_ids))

    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute(
                f"""
                SELECT
                    wpr.purchase_request_id,
                    wpr.batch_no,
                    wpr.warehouse_profile_id,
                    wpr.supplier_profile_id,
                    wpr.warehouse_nongrainrise_supplier_contact_id,
                    wpr.miller_product_id,
                    wpr.miller_online_order_id,
                    wpr.product_name,
                    wpr.ordered_quantity,
                    wpr.expected_arrival_date,
                    wpr.status,
                    wp.business_name AS warehouse_business_name
                FROM warehouse_purchase_requests wpr
                INNER JOIN warehouse_profiles wp
                    ON wp.warehouse_profile_id = wpr.warehouse_profile_id
                WHERE wpr.purchase_request_id = %s
                  AND wpr.warehouse_profile_id IN ({placeholders})
                FOR UPDATE
                """,
                [pr_id, *authorized_branch_ids],
            )
            row = cursor.fetchone()
            if not row:
                raise OrderNotFoundError("Order not found or access denied.")

            batch_no = str(row[1] or "").strip() or f"WH-{int(row[2])}-PR-{pr_id}"
            wh_profile_id = int(row[2])
            supplier_profile_id = row[3]
            external_contact_id = row[4]
            linked_miller_product_id = row[5]
            existing_online_order_id = row[6]
            product_name = str(row[7] or "Product").strip()
            ordered_qty_dec = _parse_positive_order_quantity(row[8], field="ordered_quantity")
            expected_arrival_date = row[9]
            current_status = str(row[10] or "").strip().lower()
            warehouse_business_name = str(row[11] or "Warehouse Branch").strip()

            if current_status != "requested":
                raise InvalidOrderStateError(
                    f"Only requested orders can be approved. Current status is '{current_status}'."
                )
            if existing_online_order_id is not None:
                raise InvalidOrderStateError(
                    "An online order has already been created and linked to this purchase request."
                )
            if not expected_arrival_date:
                raise OrderApprovalError(
                    "Expected arrival date is missing on this purchase request.",
                    field="expected_arrival_date",
                )

            qty_str = _format_kg(ordered_qty_dec)

            # --------------------------------------------------------------
            # PATH A: REGISTERED GRAINRISE MILLER -> AUTO-CREATE ONLINE ORDER
            # --------------------------------------------------------------
            if supplier_profile_id is not None:
                cursor.execute(
                    """
                    SELECT sp.supplier_profile_id, sp.business_name, sp.organization_name
                    FROM supplier_profiles sp
                    INNER JOIN users u ON u.user_id = sp.user_id
                    WHERE sp.supplier_profile_id = %s
                      AND LOWER(TRIM(COALESCE(u.status, ''))) = 'active'
                      AND LOWER(TRIM(COALESCE(u.user_role, ''))) IN ('miller', 'miller_manager')
                    LIMIT 1
                    """,
                    [int(supplier_profile_id)],
                )
                miller_row = cursor.fetchone()
                if not miller_row:
                    raise OrderApprovalError(
                        "The selected registered GRAINRISE Miller account is inactive or unavailable.",
                        field="supplier_profile_id",
                    )
                miller_display_name = (
                    str(miller_row[1] or "").strip()
                    or str(miller_row[2] or "").strip()
                    or f"GRAINRISE Miller #{supplier_profile_id}"
                )

                # Resolve single valid matching active non-expired Miller product via FEFO
                selected_mp = _resolve_miller_product_fefo(
                    cursor,
                    supplier_profile_id=int(supplier_profile_id),
                    product_name=product_name,
                    required_qty_dec=ordered_qty_dec,
                    linked_miller_product_id=linked_miller_product_id,
                    strict_for_approval=True,
                )

                unit_cost_dec = selected_mp["unit_cost"]
                fare_fee_dec = Decimal("0.00")
                total_price_dec = (
                    (ordered_qty_dec * unit_cost_dec) + fare_fee_dec
                ).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

                # Guard against duplicate miller_online_customer row with same batch_no + buyer
                cursor.execute(
                    """
                    SELECT online_order_id
                    FROM miller_online_customer
                    WHERE warehouse_buyer_id = %s
                      AND supplier_profile_id = %s
                      AND batch_no = %s
                    LIMIT 1
                    """,
                    [wh_profile_id, int(supplier_profile_id), batch_no],
                )
                if cursor.fetchone() is not None:
                    raise InvalidOrderStateError(
                        f"A Miller online order already exists for batch '{batch_no}'."
                    )

                # Create actual miller_online_customer order (status = 'Ordered', no premature stock deduction)
                cursor.execute(
                    """
                    INSERT INTO miller_online_customer (
                        user_buyer_id,
                        warehouse_buyer_id,
                        supplier_profile_id,
                        miller_product_id,
                        expected_arrival_date,
                        ordered_quantity,
                        fare_fee,
                        total_price,
                        batch_no,
                        status
                    ) VALUES (
                        NULL, %s, %s, %s, %s, %s, %s, %s, %s, 'Ordered'
                    )
                    """,
                    [
                        wh_profile_id,
                        int(supplier_profile_id),
                        selected_mp["product_id"],
                        expected_arrival_date,
                        ordered_qty_dec,
                        fare_fee_dec,
                        total_price_dec,
                        batch_no,
                    ],
                )
                created_online_order_id = int(cursor.lastrowid)

                # Update purchase request atomically with concurrency guard
                cursor.execute(
                    """
                    UPDATE warehouse_purchase_requests
                    SET status = 'ordered',
                        miller_product_id = %s,
                        miller_online_order_id = %s,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE purchase_request_id = %s
                      AND warehouse_profile_id = %s
                      AND LOWER(TRIM(status)) = 'requested'
                      AND miller_online_order_id IS NULL
                    """,
                    [selected_mp["product_id"], created_online_order_id, pr_id, wh_profile_id],
                )
                if cursor.rowcount == 0:
                    raise InvalidOrderStateError(
                        "This order has already been processed by another request."
                    )

                # Link online_order_id on associated date requirements & saved forecast snapshot
                cursor.execute(
                    """
                    UPDATE warehouse_inbound_date_requirements
                    SET online_order_id = %s,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE purchase_request_id = %s
                      AND warehouse_profile_id = %s
                      AND online_order_id IS NULL
                    """,
                    [created_online_order_id, pr_id, wh_profile_id],
                )
                cursor.execute(
                    """
                    UPDATE warehouse_demand_forecasting_support_from_request_orders
                    SET online_order_id = %s,
                        miller_product_id = %s
                    WHERE purchase_request_id = %s
                      AND warehouse_profile_id = %s
                      AND online_order_id IS NULL
                    """,
                    [created_online_order_id, selected_mp["product_id"], pr_id, wh_profile_id],
                )

                # 1. Warehouse Encoder approval notification
                _insert_warehouse_notification(
                    cursor,
                    warehouse_profile_id=wh_profile_id,
                    employee_type="encoder",
                    title="Request Order Approved",
                    content=(
                        f"Your request for {qty_str} kg of {product_name} has been approved by the "
                        f"Warehouse Manager and placed with {miller_display_name}."
                    ),
                    action_url="/warehouse-encoder/orders",
                )

                # 2. Miller Sales online-order notification (inside same transaction!)
                _insert_miller_sales_online_order_notification(
                    cursor,
                    supplier_profile_id=int(supplier_profile_id),
                    batch_no=batch_no,
                    product_name=selected_mp["product_name"],
                    ordered_qty_dec=ordered_qty_dec,
                    warehouse_business_name=warehouse_business_name,
                )

                return {
                    "purchase_request_id": pr_id,
                    "batch_no": batch_no,
                    "status": "ordered",
                    "supplier_source": "grainrise",
                    "miller_product_id": selected_mp["product_id"],
                    "miller_online_order_id": created_online_order_id,
                    "total_price": float(total_price_dec),
                }

            # --------------------------------------------------------------
            # PATH B: NON-GRAINRISE EXTERNAL SUPPLIER -> AUTHORIZE INBOUND
            # --------------------------------------------------------------
            if external_contact_id is None:
                raise OrderApprovalError("Purchase request is missing supplier information.")

            cursor.execute(
                """
                SELECT business_name, contact_person, status
                FROM warehouse_nongrainrise_supplier_contacts
                WHERE warehouse_nongrainrise_supplier_contact_id = %s
                  AND warehouse_profile_id = %s
                LIMIT 1
                """,
                [int(external_contact_id), wh_profile_id],
            )
            ext_row = cursor.fetchone()
            if not ext_row or str(ext_row[2] or "").strip().lower() != "active":
                raise OrderApprovalError(
                    "The selected Non-GRAINRISE supplier contact is inactive or not authorized for this branch.",
                    field="warehouse_nongrainrise_supplier_contact_id",
                )

            ext_supplier_name = (
                str(ext_row[0] or "").strip()
                or str(ext_row[1] or "").strip()
                or "External Supplier"
            )

            cursor.execute(
                """
                UPDATE warehouse_purchase_requests
                SET status = 'ordered',
                    miller_online_order_id = NULL,
                    updated_at = CURRENT_TIMESTAMP
                WHERE purchase_request_id = %s
                  AND warehouse_profile_id = %s
                  AND LOWER(TRIM(status)) = 'requested'
                """,
                [pr_id, wh_profile_id],
            )
            if cursor.rowcount == 0:
                raise InvalidOrderStateError(
                    "This order has already been processed by another request."
                )

            # 1. Warehouse Encoder approval notification
            _insert_warehouse_notification(
                cursor,
                warehouse_profile_id=wh_profile_id,
                employee_type="encoder",
                title="Request Order Approved",
                content=(
                    f"Your request for {qty_str} kg of {product_name} has been approved by the "
                    f"Warehouse Manager."
                ),
                action_url="/warehouse-encoder/orders",
            )

            # 2. Warehouse Procurement receiving notification (resolved from App.jsx)
            _insert_warehouse_notification(
                cursor,
                warehouse_profile_id=wh_profile_id,
                employee_type="procurement",
                title="New Approved Inbound Order",
                content=(
                    f"A new approved inbound order for {qty_str} kg of {product_name} from "
                    f"{ext_supplier_name} is awaiting procurement receiving."
                ),
                action_url="/warehouse-procurement/receiving-orders",
            )

            return {
                "purchase_request_id": pr_id,
                "batch_no": batch_no,
                "status": "ordered",
                "supplier_source": "non_grainrise",
                "miller_product_id": None,
                "miller_online_order_id": None,
            }

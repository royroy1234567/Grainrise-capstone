import datetime
import re
from decimal import Decimal
from zoneinfo import ZoneInfo

from django.db import connection
from django.utils import timezone

from api.warehouse_function.order_approval.selectors import (
    _compute_supplier_display_name,
    _map_purchase_request_display_status,
    _map_unlinked_online_order_display_status,
    _resolve_photo_url,
    _row_to_dict,
    _rows_to_dicts,
    _strip_html_to_plain,
    format_readable_date,
    format_readable_qty,
    parse_order_ref,
)

PH_TZ = ZoneInfo("Asia/Manila")

DISPLAY_STATUS_LABELS = {
    "requested": "Requested",
    "ordered": "Ordered",
    "partially_received": "Partially Received",
    "received": "Received",
    "declined": "Declined",
}

PENDING_STATUS_KEYS = {"requested", "ordered", "partially_received"}

_MILLER_DECLINE_REASON_RE = re.compile(
    r"was declined for the following reason:\s*(.+?)\s*\.?\s*$",
    re.IGNORECASE | re.DOTALL,
)


def format_readable_currency(val):
    if val is None:
        return None
    try:
        f_val = float(val)
        return f"₱ {f_val:,.2f}"
    except (ValueError, TypeError):
        return f"₱ {val}"


def _to_ph_date_iso(dt_val):
    if dt_val is None:
        return ""
    if isinstance(dt_val, datetime.datetime):
        if timezone.is_aware(dt_val):
            return dt_val.astimezone(PH_TZ).strftime("%Y-%m-%d")
        return dt_val.strftime("%Y-%m-%d")
    if isinstance(dt_val, datetime.date):
        return dt_val.strftime("%Y-%m-%d")
    s = str(dt_val).strip()
    return s[:10] if len(s) >= 10 else ""


def _to_sort_timestamp(dt_val):
    if dt_val is None:
        return datetime.datetime(1970, 1, 1, tzinfo=PH_TZ)
    if isinstance(dt_val, datetime.datetime):
        if timezone.is_aware(dt_val):
            return dt_val.astimezone(PH_TZ)
        return dt_val.replace(tzinfo=PH_TZ)
    if isinstance(dt_val, datetime.date):
        return datetime.datetime(dt_val.year, dt_val.month, dt_val.day, tzinfo=PH_TZ)
    return datetime.datetime(1970, 1, 1, tzinfo=PH_TZ)


def _format_display_status(status_key):
    return DISPLAY_STATUS_LABELS.get(str(status_key or "").strip().lower(), "Requested")


def _extract_miller_decline_reason(warehouse_profile_id, supplier_profile_id, batch_no):
    """
    Retrieve the actual decline reason sent by a GRAINRISE Miller via the
    existing `decline_miller_online_order` workflow (`messages` table).
    Never fabricates a reason if no matching message exists.
    """
    if not warehouse_profile_id or not supplier_profile_id or not batch_no:
        return None, None

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT message_content, created_at
            FROM messages
            WHERE sender_supplier_profile_id = %s
              AND receiver_warehouse_profile_id = %s
              AND message_content LIKE %s
            ORDER BY created_at DESC, message_id DESC
            LIMIT 1
            """,
            [int(supplier_profile_id), int(warehouse_profile_id), f"Your order {batch_no}%"],
        )
        row = cursor.fetchone()

    if not row or not row[0]:
        return None, None

    content = str(row[0]).strip()
    match = _MILLER_DECLINE_REASON_RE.search(content)
    extracted = match.group(1).strip() if match else content
    declined_at = row[1]
    return (extracted or None), declined_at


def _fetch_encoder_receiving_details(
    *,
    warehouse_profile_id,
    is_grainrise,
    purchase_request_id=None,
    online_order_id=None,
):
    """
    Retrieve ALL associated receiving records (never LIMIT 1) and payment details
    strictly scoped to `warehouse_profile_id` without duplicating receiving quantities
    when multiple payment reference rows exist.

    Sources:
    - Registered GRAINRISE Miller: `miller_online_customer_receiving_history`
      + `warehouse_products` (`miller_online_receiving_id`)
      + `warehouse_finance_payables_payment_references` (`miller_receiving_id`)
      + `miller_online_orders_payment` (`cod_id` / `online_order_id`)
    - Non-GRAINRISE Supplier: `warehouse_nongrainrise_supplier_receiving_history`
      + `warehouse_finance_payables_payment_references` (`nongrainrise_receiving_id`)

    Never queries `warehouse_online_customer_receiving_history`.
    """
    raw_rows = []
    if is_grainrise and online_order_id is not None:
        sql_reg = """
            SELECT
                rh.receiving_id,
                rh.receiving_reference_no,
                rh.total_received,
                rh.received_good,
                rh.received_bad,
                rh.payables,
                rh.status AS rh_status,
                rh.received_at,
                (
                    SELECT wp_rec.product_code
                    FROM warehouse_products wp_rec
                    WHERE wp_rec.miller_online_receiving_id = rh.receiving_id
                      AND wp_rec.warehouse_profile_id = %s
                    ORDER BY wp_rec.product_id ASC
                    LIMIT 1
                ) AS product_code,
                fpay.payable_reference_id,
                fpay.paid_at,
                fpay.payment_method,
                fpay.payment_reference_id,
                moop.status AS miller_payment_status
            FROM miller_online_customer_receiving_history rh
            LEFT JOIN warehouse_finance_payables_payment_references fpay
                ON fpay.miller_receiving_id = rh.receiving_id
               AND fpay.warehouse_profile_id = %s
            LEFT JOIN miller_online_orders_payment moop
                ON moop.cod_id = fpay.miller_online_payment_id
            WHERE rh.online_order_id = %s
              AND (rh.warehouse_buyer_id = %s OR rh.warehouse_buyer_id IS NULL)
            ORDER BY rh.receiving_id ASC, fpay.payable_reference_id ASC
        """
        with connection.cursor() as cursor:
            cursor.execute(
                sql_reg,
                [
                    int(warehouse_profile_id),
                    int(warehouse_profile_id),
                    int(online_order_id),
                    int(warehouse_profile_id),
                ],
            )
            raw_rows = _rows_to_dicts(cursor)

    elif (not is_grainrise) and purchase_request_id is not None:
        sql_ext = """
            SELECT
                rh.receiving_id,
                rh.receiving_reference_no,
                rh.total_received,
                rh.received_good,
                rh.received_bad,
                rh.price_per_kg,
                rh.total_price,
                rh.status AS rh_status,
                rh.received_at,
                NULL AS product_code,
                fpay.payable_reference_id,
                fpay.paid_at,
                fpay.payment_method,
                fpay.payment_reference_id,
                NULL AS miller_payment_status
            FROM warehouse_nongrainrise_supplier_receiving_history rh
            LEFT JOIN warehouse_finance_payables_payment_references fpay
                ON fpay.nongrainrise_receiving_id = rh.receiving_id
               AND fpay.warehouse_profile_id = rh.warehouse_profile_id
            WHERE rh.purchase_request_id = %s
              AND rh.warehouse_profile_id = %s
            ORDER BY rh.receiving_id ASC, fpay.payable_reference_id ASC
        """
        with connection.cursor() as cursor:
            cursor.execute(sql_ext, [int(purchase_request_id), int(warehouse_profile_id)])
            raw_rows = _rows_to_dicts(cursor)

    # Deduplicate by `receiving_id` so multiple payment rows never double-count quantities or prices
    grouped = {}
    ordered_ids = []
    for r in raw_rows:
        rid = int(r["receiving_id"])
        if rid not in grouped:
            grouped[rid] = {
                "base": r,
                "payments": [],
            }
            ordered_ids.append(rid)
        if r.get("payable_reference_id") is not None or r.get("miller_payment_status") is not None:
            grouped[rid]["payments"].append(
                {
                    "payable_reference_id": r.get("payable_reference_id"),
                    "paid_at": r.get("paid_at"),
                    "payment_method": r.get("payment_method"),
                    "payment_reference_id": r.get("payment_reference_id"),
                    "miller_payment_status": r.get("miller_payment_status"),
                }
            )

    if not ordered_ids:
        return {
            "has_records": False,
            "records_count": 0,
            "product_code": "In Process",
            "receiving_reference_no": "In Process",
            "total_received": "In Process",
            "total_received_raw": 0.0,
            "received_good": "In Process",
            "received_good_raw": 0.0,
            "received_bad": "In Process",
            "received_bad_raw": 0.0,
            "price_per_kg": "In Process",
            "total_price": "In Process",
            "total_price_raw": None,
            "payment_status": "In Process",
            "records": [],
        }

    # Check fallback direct order-level miller_online_orders_payment only when no fpay linked
    order_level_moop_status = None
    if is_grainrise and online_order_id is not None:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT status
                FROM miller_online_orders_payment
                WHERE online_order_id = %s
                  AND (warehouse_payer_id = %s OR warehouse_payer_id IS NULL)
                ORDER BY cod_id DESC
                LIMIT 1
                """,
                [int(online_order_id), int(warehouse_profile_id)],
            )
            moop_row = cursor.fetchone()
            if moop_row and moop_row[0]:
                order_level_moop_status = str(moop_row[0]).strip().lower()

    total_received_sum = Decimal("0.00")
    total_good_sum = Decimal("0.00")
    total_bad_sum = Decimal("0.00")
    total_price_sum = Decimal("0.00")
    has_any_price = False

    distinct_unit_prices = []
    distinct_product_codes = []
    distinct_refs = []

    paid_count = 0
    partial_paid_found = False
    request_to_pay_found = False
    unpaid_found = False
    pending_found = False

    records = []
    for rid in ordered_ids:
        entry = grouped[rid]
        base = entry["base"]
        payments = entry["payments"]

        rec_total = Decimal(str(base.get("total_received") if base.get("total_received") is not None else "0"))
        rec_good = Decimal(str(base.get("received_good") if base.get("received_good") is not None else "0"))
        rec_bad = Decimal(str(base.get("received_bad") if base.get("received_bad") is not None else "0"))

        total_received_sum += rec_total
        total_good_sum += rec_good
        total_bad_sum += rec_bad

        # Determine actual per-record procurement price_per_kg and total_price
        if is_grainrise:
            rec_total_price = (
                Decimal(str(base["payables"]))
                if base.get("payables") is not None
                else None
            )
            denom = rec_good if rec_good > 0 else (rec_total if rec_total > 0 else Decimal("0"))
            rec_price_per_kg = (
                (rec_total_price / denom).quantize(Decimal("0.01"))
                if (rec_total_price is not None and denom > 0)
                else None
            )
        else:
            rec_price_per_kg = (
                Decimal(str(base["price_per_kg"])).quantize(Decimal("0.01"))
                if base.get("price_per_kg") is not None
                else None
            )
            rec_total_price = (
                Decimal(str(base["total_price"])).quantize(Decimal("0.01"))
                if base.get("total_price") is not None
                else None
            )

        if rec_total_price is not None:
            total_price_sum += rec_total_price
            has_any_price = True

        if rec_price_per_kg is not None:
            distinct_unit_prices.append(rec_price_per_kg)

        p_code = str(base.get("product_code") or "").strip()
        if p_code and p_code not in distinct_product_codes:
            distinct_product_codes.append(p_code)

        ref_no = str(base.get("receiving_reference_no") or "").strip()
        if ref_no:
            distinct_refs.append(ref_no)

        # Resolve per-record payment status
        rh_st = str(base.get("rh_status") or "").strip().lower()
        any_paid_at = any(p.get("paid_at") is not None for p in payments)
        any_moop_paid = any(
            str(p.get("miller_payment_status") or "").strip().lower() == "paid"
            for p in payments
        )
        # Only use order-level moop status if single record or rh_status explicitly aligns
        is_row_paid = any_paid_at or (rh_st == "paid") or any_moop_paid or (
            len(ordered_ids) == 1 and order_level_moop_status == "paid" and rh_st not in ("unpaid", "pending")
        )

        if is_row_paid:
            row_pay_label = "Paid"
            paid_count += 1
        elif rh_st in ("partially_paid", "partially paid"):
            row_pay_label = "Partially Paid"
            partial_paid_found = True
        elif rh_st in ("request_to_pay", "request to pay"):
            row_pay_label = "Request to Pay"
            request_to_pay_found = True
        elif rh_st == "unpaid":
            row_pay_label = "Unpaid"
            unpaid_found = True
        elif rh_st == "pending":
            row_pay_label = "Pending"
            pending_found = True
        else:
            row_pay_label = "Pending"
            pending_found = True

        records.append(
            {
                "receiving_id": rid,
                "product_code": p_code or "In Process",
                "receiving_reference_no": ref_no or f"REC-{rid}",
                "total_received": format_readable_qty(float(rec_total)),
                "total_received_raw": float(rec_total),
                "received_good": format_readable_qty(float(rec_good)),
                "received_good_raw": float(rec_good),
                "received_bad": format_readable_qty(float(rec_bad)),
                "received_bad_raw": float(rec_bad),
                "price_per_kg": format_readable_currency(float(rec_price_per_kg))
                if rec_price_per_kg is not None
                else "In Process",
                "price_per_kg_raw": float(rec_price_per_kg) if rec_price_per_kg is not None else None,
                "total_price": format_readable_currency(float(rec_total_price))
                if rec_total_price is not None
                else "In Process",
                "total_price_raw": float(rec_total_price) if rec_total_price is not None else None,
                "payment_status": row_pay_label,
                "received_at": format_readable_date(base.get("received_at")) or "—",
            }
        )

    # Combined payment status across all records
    if paid_count == len(ordered_ids):
        combined_payment_status = "Paid"
    elif paid_count > 0 or partial_paid_found:
        combined_payment_status = "Partially Paid"
    elif request_to_pay_found:
        combined_payment_status = "Request to Pay"
    elif unpaid_found:
        combined_payment_status = "Unpaid"
    elif pending_found:
        combined_payment_status = "Pending"
    else:
        combined_payment_status = "In Process"

    # Combined product code
    if not distinct_product_codes:
        combined_product_code = "In Process"
    elif len(distinct_product_codes) == 1:
        combined_product_code = distinct_product_codes[0]
    else:
        combined_product_code = ", ".join(distinct_product_codes)

    # Combined reference no.
    if len(records) == 1:
        combined_ref_no = records[0]["receiving_reference_no"]
    else:
        combined_ref_no = f"{len(records)} Receiving Records"

    # Combined price per kg (never assume identical across records!)
    if not distinct_unit_prices:
        combined_price_per_kg = "In Process"
    else:
        unique_prices = sorted(set(distinct_unit_prices))
        if len(unique_prices) == 1:
            combined_price_per_kg = format_readable_currency(float(unique_prices[0]))
        else:
            combined_price_per_kg = (
                f"Varies ({format_readable_currency(float(unique_prices[0]))} – "
                f"{format_readable_currency(float(unique_prices[-1]))})"
            )

    return {
        "has_records": True,
        "records_count": len(records),
        "product_code": combined_product_code,
        "receiving_reference_no": combined_ref_no,
        "total_received": format_readable_qty(float(total_received_sum)),
        "total_received_raw": float(total_received_sum),
        "received_good": format_readable_qty(float(total_good_sum)),
        "received_good_raw": float(total_good_sum),
        "received_bad": format_readable_qty(float(total_bad_sum)),
        "received_bad_raw": float(total_bad_sum),
        "price_per_kg": combined_price_per_kg,
        "total_price": format_readable_currency(float(total_price_sum)) if has_any_price else "In Process",
        "total_price_raw": float(total_price_sum) if has_any_price else None,
        "payment_status": combined_payment_status,
        "records": records,
    }


def get_warehouse_encoder_order_history_list(
    warehouse_profile_id,
    *,
    search=None,
    source=None,
    status_filter=None,
    start_date=None,
    end_date=None,
    sort_by=None,
):
    """
    Retrieve actual purchase requests and unlinked Miller online orders strictly
    scoped to the authenticated Warehouse Encoder's `warehouse_profile_id`.
    Prevents duplicate rows when `warehouse_purchase_requests.miller_online_order_id`
    is linked. Default sort: Order Date (Newest First).
    """
    wh_id = int(warehouse_profile_id)
    search_q = str(search or "").strip().lower()
    source_q = str(source or "").strip().lower()
    status_q = str(status_filter or "").strip().lower().replace(" ", "_")
    start_d = str(start_date or "").strip()[:10]
    end_d = str(end_date or "").strip()[:10]

    sql_pr = """
        SELECT
            wpr.purchase_request_id,
            wpr.batch_no,
            wpr.warehouse_profile_id,
            wpr.supplier_profile_id,
            wpr.warehouse_nongrainrise_supplier_contact_id,
            wpr.miller_online_order_id,
            wpr.product_name,
            wpr.ordered_quantity,
            wpr.status,
            wpr.created_at,
            wpr.updated_at,
            moc.batch_no AS online_batch_no,
            moc.status AS linked_online_status,
            sp.business_name AS registered_business_name,
            sp.organization_name AS registered_organization_name,
            ngsc.business_name AS external_business_name,
            ngsc.contact_person AS external_contact_person,
            COALESCE(reg_rec.total_received, ext_rec.total_received, 0) AS total_received_qty
        FROM warehouse_purchase_requests wpr
        LEFT JOIN miller_online_customer moc
            ON moc.online_order_id = wpr.miller_online_order_id
           AND moc.warehouse_buyer_id = wpr.warehouse_profile_id
        LEFT JOIN supplier_profiles sp
            ON sp.supplier_profile_id = wpr.supplier_profile_id
        LEFT JOIN warehouse_nongrainrise_supplier_contacts ngsc
            ON ngsc.warehouse_nongrainrise_supplier_contact_id = wpr.warehouse_nongrainrise_supplier_contact_id
           AND ngsc.warehouse_profile_id = wpr.warehouse_profile_id
        LEFT JOIN (
            SELECT online_order_id, SUM(COALESCE(total_received, 0)) AS total_received
            FROM miller_online_customer_receiving_history
            WHERE warehouse_buyer_id = %s
            GROUP BY online_order_id
        ) reg_rec
            ON reg_rec.online_order_id = wpr.miller_online_order_id
        LEFT JOIN (
            SELECT purchase_request_id, SUM(COALESCE(total_received, 0)) AS total_received
            FROM warehouse_nongrainrise_supplier_receiving_history
            WHERE warehouse_profile_id = %s
            GROUP BY purchase_request_id
        ) ext_rec
            ON ext_rec.purchase_request_id = wpr.purchase_request_id
        WHERE wpr.warehouse_profile_id = %s
    """

    sql_unlinked_moc = """
        SELECT
            moc.online_order_id,
            moc.batch_no,
            moc.warehouse_buyer_id AS warehouse_profile_id,
            moc.supplier_profile_id,
            moc.ordered_quantity,
            moc.status AS online_status,
            moc.created_at,
            moc.updated_at,
            mp.product_name,
            sp.business_name AS registered_business_name,
            sp.organization_name AS registered_organization_name,
            COALESCE(reg_rec.total_received, 0) AS total_received_qty
        FROM miller_online_customer moc
        INNER JOIN supplier_profiles sp
            ON sp.supplier_profile_id = moc.supplier_profile_id
        LEFT JOIN miller_products mp
            ON mp.product_id = moc.miller_product_id
        LEFT JOIN (
            SELECT online_order_id, SUM(COALESCE(total_received, 0)) AS total_received
            FROM miller_online_customer_receiving_history
            WHERE warehouse_buyer_id = %s
            GROUP BY online_order_id
        ) reg_rec
            ON reg_rec.online_order_id = moc.online_order_id
        WHERE moc.warehouse_buyer_id = %s
          AND NOT EXISTS (
              SELECT 1
              FROM warehouse_purchase_requests wpr
              WHERE wpr.miller_online_order_id = moc.online_order_id
                AND wpr.warehouse_profile_id = moc.warehouse_buyer_id
          )
    """

    with connection.cursor() as cursor:
        cursor.execute(sql_pr, [wh_id, wh_id, wh_id])
        pr_rows = _rows_to_dicts(cursor)

        cursor.execute(sql_unlinked_moc, [wh_id, wh_id])
        unlinked_rows = _rows_to_dicts(cursor)

    combined = []

    for r in pr_rows:
        is_grainrise = r.get("supplier_profile_id") is not None
        status_key = _map_purchase_request_display_status(
            r.get("status"),
            r.get("linked_online_status"),
            r.get("ordered_quantity"),
            r.get("total_received_qty"),
        )
        supplier_display = _compute_supplier_display_name(
            supplier_profile_id=r.get("supplier_profile_id"),
            registered_business_name=r.get("registered_business_name"),
            registered_organization_name=r.get("registered_organization_name"),
            external_business_name=r.get("external_business_name"),
            external_contact_person=r.get("external_contact_person"),
        )
        batch_no = (
            str(r.get("batch_no") or "").strip()
            or str(r.get("online_batch_no") or "").strip()
            or f"PR-{int(r['purchase_request_id'])}"
        )
        raw_qty = round(float(r.get("ordered_quantity") or 0.0), 2)
        qty_formatted = format_readable_qty(raw_qty)
        created_at_dt = r.get("created_at")
        date_iso = _to_ph_date_iso(created_at_dt)
        order_ref = str(int(r["purchase_request_id"]))

        combined.append(
            {
                "id": order_ref,
                "order_ref": order_ref,
                "source_type": "purchase_request",
                "purchase_request_id": int(r["purchase_request_id"]),
                "online_order_id": int(r["miller_online_order_id"])
                if r.get("miller_online_order_id") is not None
                else None,
                "supplier_source": "grainrise" if is_grainrise else "non_grainrise",
                "supplier_source_label": "GRAINRISE Miller" if is_grainrise else "Non-GRAINRISE",
                "batchId": batch_no,
                "batch_no": batch_no,
                "variant": str(r.get("product_name") or "").strip(),
                "product_name": str(r.get("product_name") or "").strip(),
                "stockQty": qty_formatted,
                "ordered_quantity": raw_qty,
                "ordered_quantity_formatted": qty_formatted,
                "supplier": supplier_display,
                "supplier_name": supplier_display,
                "status": _format_display_status(status_key),
                "status_key": status_key,
                "miller_fulfillment_status": str(r.get("linked_online_status") or "").strip() or None,
                "date": date_iso,
                "created_at": created_at_dt.isoformat() if hasattr(created_at_dt, "isoformat") else None,
                "created_at_formatted": format_readable_date(created_at_dt),
                "_sort_dt": _to_sort_timestamp(created_at_dt),
            }
        )

    for r in unlinked_rows:
        status_key = _map_unlinked_online_order_display_status(
            r.get("online_status"),
            r.get("ordered_quantity"),
            r.get("total_received_qty"),
        )
        supplier_display = _compute_supplier_display_name(
            supplier_profile_id=r.get("supplier_profile_id"),
            registered_business_name=r.get("registered_business_name"),
            registered_organization_name=r.get("registered_organization_name"),
        )
        online_id = int(r["online_order_id"])
        batch_no = str(r.get("batch_no") or "").strip() or f"ORDER-{online_id}"
        raw_qty = round(float(r.get("ordered_quantity") or 0.0), 2)
        qty_formatted = format_readable_qty(raw_qty)
        created_at_dt = r.get("created_at")
        date_iso = _to_ph_date_iso(created_at_dt)
        order_ref = f"mo-{online_id}"

        combined.append(
            {
                "id": order_ref,
                "order_ref": order_ref,
                "source_type": "miller_online_order",
                "purchase_request_id": None,
                "online_order_id": online_id,
                "supplier_source": "grainrise",
                "supplier_source_label": "GRAINRISE Miller",
                "batchId": batch_no,
                "batch_no": batch_no,
                "variant": str(r.get("product_name") or "").strip() or "Milled Rice",
                "product_name": str(r.get("product_name") or "").strip() or "Milled Rice",
                "stockQty": qty_formatted,
                "ordered_quantity": raw_qty,
                "ordered_quantity_formatted": qty_formatted,
                "supplier": supplier_display,
                "supplier_name": supplier_display,
                "status": _format_display_status(status_key),
                "status_key": status_key,
                "miller_fulfillment_status": str(r.get("online_status") or "").strip() or None,
                "date": date_iso,
                "created_at": created_at_dt.isoformat() if hasattr(created_at_dt, "isoformat") else None,
                "created_at_formatted": format_readable_date(created_at_dt),
                "_sort_dt": _to_sort_timestamp(created_at_dt),
            }
        )

    # Apply optional filters
    filtered = []
    for item in combined:
        if source_q in ("grainrise", "non_grainrise") and item["supplier_source"] != source_q:
            continue
        if status_q and status_q != "all":
            if status_q == "pending":
                if item["status_key"] not in PENDING_STATUS_KEYS:
                    continue
            elif item["status_key"] != status_q:
                continue
        if start_d and (not item["date"] or item["date"] < start_d):
            continue
        if end_d and (not item["date"] or item["date"] > end_d):
            continue
        if search_q:
            haystack = " ".join(
                [
                    item["batch_no"].lower(),
                    item["variant"].lower(),
                    item["supplier"].lower(),
                ]
            )
            if search_q not in haystack:
                continue
        filtered.append(item)

    # Sort
    sort_key = str(sort_by or "date-desc").strip().lower()
    if sort_key == "date-asc":
        filtered.sort(key=lambda x: (x["_sort_dt"], x["order_ref"]))
    elif sort_key == "variant-asc":
        filtered.sort(key=lambda x: (x["variant"].lower(), -x["_sort_dt"].timestamp()))
    elif sort_key == "variant-desc":
        filtered.sort(key=lambda x: (x["variant"].lower(), x["_sort_dt"].timestamp()), reverse=True)
    elif sort_key == "qty-desc":
        filtered.sort(key=lambda x: (-x["ordered_quantity"], -x["_sort_dt"].timestamp()))
    elif sort_key == "qty-asc":
        filtered.sort(key=lambda x: (x["ordered_quantity"], -x["_sort_dt"].timestamp()))
    else:
        # Default: Order Date (Newest First)
        filtered.sort(key=lambda x: (x["_sort_dt"], x["order_ref"]), reverse=True)

    for item in filtered:
        item.pop("_sort_dt", None)

    return filtered


def get_warehouse_encoder_order_history_detail(warehouse_profile_id, order_ref):
    """
    Retrieve comprehensive read-only order details strictly scoped to the
    authenticated Warehouse Encoder's `warehouse_profile_id`.
    Never calls Gemini or Copernicus CDS.
    """
    wh_id = int(warehouse_profile_id)
    try:
        source_type, record_id = parse_order_ref(order_ref)
    except ValueError:
        return None

    if source_type == "purchase_request":
        sql = """
            SELECT
                wpr.purchase_request_id,
                wpr.batch_no,
                wpr.warehouse_profile_id,
                wpr.requested_by_employee_id,
                wpr.supplier_profile_id,
                wpr.warehouse_nongrainrise_supplier_contact_id,
                wpr.miller_product_id,
                wpr.miller_online_order_id,
                wpr.product_name,
                wpr.product_description,
                wpr.product_photo,
                wpr.ordered_quantity,
                wpr.expected_arrival_date,
                wpr.status,
                wpr.created_at,
                wpr.updated_at,
                moc.batch_no AS online_batch_no,
                moc.status AS linked_online_status,
                sp.business_name AS registered_business_name,
                sp.organization_name AS registered_organization_name,
                ngsc.business_name AS external_business_name,
                ngsc.contact_person AS external_contact_person,
                idr.target_arrival_date,
                idr.required_by_date,
                TRIM(CONCAT_WS(' ', NULLIF(TRIM(emp_set.first_name), ''), NULLIF(TRIM(emp_set.last_name), ''))) AS set_by_name,
                TRIM(CONCAT_WS(' ', NULLIF(TRIM(mgr_adj.first_name), ''), NULLIF(TRIM(mgr_adj.last_name), ''))) AS adjusted_by_name,
                mgr_adj.username AS adjusted_by_username
            FROM warehouse_purchase_requests wpr
            LEFT JOIN miller_online_customer moc
                ON moc.online_order_id = wpr.miller_online_order_id
               AND moc.warehouse_buyer_id = wpr.warehouse_profile_id
            LEFT JOIN supplier_profiles sp
                ON sp.supplier_profile_id = wpr.supplier_profile_id
            LEFT JOIN warehouse_nongrainrise_supplier_contacts ngsc
                ON ngsc.warehouse_nongrainrise_supplier_contact_id = wpr.warehouse_nongrainrise_supplier_contact_id
               AND ngsc.warehouse_profile_id = wpr.warehouse_profile_id
            LEFT JOIN warehouse_inbound_date_requirements idr
                ON (
                    idr.purchase_request_id = wpr.purchase_request_id
                    OR (wpr.miller_online_order_id IS NOT NULL AND idr.online_order_id = wpr.miller_online_order_id)
                )
               AND idr.warehouse_profile_id = wpr.warehouse_profile_id
            LEFT JOIN warehouse_employees emp_set
                ON emp_set.warehouse_employee_id = COALESCE(idr.set_by_employee_id, wpr.requested_by_employee_id)
            LEFT JOIN users mgr_adj
                ON mgr_adj.user_id = idr.adjusted_by_user_id
            WHERE wpr.purchase_request_id = %s
              AND wpr.warehouse_profile_id = %s
            LIMIT 1
        """
        with connection.cursor() as cursor:
            cursor.execute(sql, [record_id, wh_id])
            row = _row_to_dict(cursor)

        if not row:
            return None

        is_grainrise = row.get("supplier_profile_id") is not None
        pr_id = int(row["purchase_request_id"])
        linked_online_id = (
            int(row["miller_online_order_id"])
            if row.get("miller_online_order_id") is not None
            else None
        )
        receiving = _fetch_encoder_receiving_details(
            warehouse_profile_id=wh_id,
            is_grainrise=is_grainrise,
            purchase_request_id=pr_id,
            online_order_id=linked_online_id,
        )
        status_key = _map_purchase_request_display_status(
            row.get("status"),
            row.get("linked_online_status"),
            row.get("ordered_quantity"),
            receiving["total_received_raw"],
        )
        supplier_display = _compute_supplier_display_name(
            supplier_profile_id=row.get("supplier_profile_id"),
            registered_business_name=row.get("registered_business_name"),
            registered_organization_name=row.get("registered_organization_name"),
            external_business_name=row.get("external_business_name"),
            external_contact_person=row.get("external_contact_person"),
        )
        batch_no = (
            str(row.get("batch_no") or "").strip()
            or str(row.get("online_batch_no") or "").strip()
            or f"PR-{pr_id}"
        )
        raw_qty = round(float(row.get("ordered_quantity") or 0.0), 2)
        set_by_name = (row.get("set_by_name") or "").strip() or "In Process"
        adjusted_by_name = (
            (row.get("adjusted_by_name") or "").strip()
            or (row.get("adjusted_by_username") or "").strip()
            or "Not Adjusted"
        )
        plain_desc = _strip_html_to_plain(row.get("product_description"))

        # Resolve declined reason & source (Warehouse Manager vs GRAINRISE Miller)
        declined_info = None
        if status_key == "declined":
            with connection.cursor() as cursor:
                cursor.execute(
                    """
                    SELECT reason, created_at
                    FROM warehouse_inbound_declined_reason
                    WHERE warehouse_profile_id = %s
                      AND (
                          purchase_request_id = %s
                          OR (%s IS NOT NULL AND online_order_id = %s)
                      )
                    ORDER BY created_at DESC, inbound_rejection_id DESC
                    LIMIT 1
                    """,
                    [wh_id, pr_id, linked_online_id, linked_online_id],
                )
                drow = cursor.fetchone()

            if drow and drow[0]:
                declined_info = {
                    "declined_by_role": "warehouse_manager",
                    "declined_by_label": "Warehouse Manager",
                    "reason": str(drow[0]).strip(),
                    "declined_at_formatted": format_readable_date(drow[1]),
                }
            elif is_grainrise and str(row.get("linked_online_status") or "").strip().lower() in (
                "declined",
                "rejected",
                "cancelled",
                "canceled",
            ):
                miller_reason, miller_declined_at = _extract_miller_decline_reason(
                    wh_id,
                    row.get("supplier_profile_id"),
                    str(row.get("online_batch_no") or "").strip() or batch_no,
                )
                declined_info = {
                    "declined_by_role": "miller_supplier",
                    "declined_by_label": "GRAINRISE Miller Supplier",
                    "reason": miller_reason,
                    "declined_at_formatted": format_readable_date(miller_declined_at),
                }
            else:
                declined_info = {
                    "declined_by_role": "warehouse_manager",
                    "declined_by_label": "Warehouse Manager",
                    "reason": None,
                    "declined_at_formatted": None,
                }

        return {
            "id": str(pr_id),
            "order_ref": str(pr_id),
            "source_type": "purchase_request",
            "purchase_request_id": pr_id,
            "online_order_id": linked_online_id,
            "batch_no": batch_no,
            "variant": str(row.get("product_name") or "").strip(),
            "supplier_name": supplier_display,
            "supplier_source": "grainrise" if is_grainrise else "non_grainrise",
            "supplier_source_label": "GRAINRISE Miller" if is_grainrise else "Non-GRAINRISE",
            "product_photo": row.get("product_photo"),
            "product_photo_url": _resolve_photo_url(row.get("product_photo")),
            "product_description": plain_desc,
            "ordered_quantity": raw_qty,
            "ordered_quantity_formatted": format_readable_qty(raw_qty),
            "expected_arrival_date": str(row.get("expected_arrival_date"))[:10]
            if row.get("expected_arrival_date")
            else None,
            "expected_arrival_date_formatted": format_readable_date(row.get("expected_arrival_date"))
            or "In Process",
            "created_at": row["created_at"].isoformat() if hasattr(row.get("created_at"), "isoformat") else None,
            "created_at_formatted": format_readable_date(row.get("created_at")) or "In Process",
            "updated_at": row["updated_at"].isoformat() if hasattr(row.get("updated_at"), "isoformat") else None,
            "updated_at_formatted": format_readable_date(row.get("updated_at")) or "In Process",
            "procurement_status": _format_display_status(status_key),
            "status": _format_display_status(status_key),
            "status_key": status_key,
            "miller_fulfillment_status": str(row.get("linked_online_status") or "").strip() or None,
            "date_requirements": {
                "target_arrival_date": str(row.get("target_arrival_date"))[:10]
                if row.get("target_arrival_date")
                else None,
                "target_arrival_date_formatted": format_readable_date(row.get("target_arrival_date"))
                or "In Process",
                "required_by_date": str(row.get("required_by_date"))[:10]
                if row.get("required_by_date")
                else None,
                "required_by_date_formatted": format_readable_date(row.get("required_by_date"))
                or "In Process",
                "set_by": set_by_name,
                "adjusted_by": adjusted_by_name,
            },
            "procurement_receiving": receiving,
            "declined_info": declined_info,
        }

    # Unlinked Miller online order (`mo-<online_order_id>`)
    sql_moc = """
        SELECT
            moc.online_order_id,
            moc.batch_no,
            moc.warehouse_buyer_id AS warehouse_profile_id,
            moc.supplier_profile_id,
            moc.miller_product_id,
            moc.ordered_quantity,
            moc.expected_arrival_date,
            moc.status AS online_status,
            moc.created_at,
            moc.updated_at,
            mp.product_name,
            mp.product_description,
            mp.product_image,
            sp.business_name AS registered_business_name,
            sp.organization_name AS registered_organization_name,
            idr.target_arrival_date,
            idr.required_by_date,
            TRIM(CONCAT_WS(' ', NULLIF(TRIM(emp_set.first_name), ''), NULLIF(TRIM(emp_set.last_name), ''))) AS set_by_name,
            TRIM(CONCAT_WS(' ', NULLIF(TRIM(mgr_adj.first_name), ''), NULLIF(TRIM(mgr_adj.last_name), ''))) AS adjusted_by_name,
            mgr_adj.username AS adjusted_by_username
        FROM miller_online_customer moc
        INNER JOIN supplier_profiles sp
            ON sp.supplier_profile_id = moc.supplier_profile_id
        LEFT JOIN miller_products mp
            ON mp.product_id = moc.miller_product_id
        LEFT JOIN warehouse_inbound_date_requirements idr
            ON idr.online_order_id = moc.online_order_id
           AND idr.warehouse_profile_id = moc.warehouse_buyer_id
        LEFT JOIN warehouse_employees emp_set
            ON emp_set.warehouse_employee_id = idr.set_by_employee_id
        LEFT JOIN users mgr_adj
            ON mgr_adj.user_id = idr.adjusted_by_user_id
        WHERE moc.online_order_id = %s
          AND moc.warehouse_buyer_id = %s
        LIMIT 1
    """
    with connection.cursor() as cursor:
        cursor.execute(sql_moc, [record_id, wh_id])
        row = _row_to_dict(cursor)

    if not row:
        return None

    online_id = int(row["online_order_id"])
    receiving = _fetch_encoder_receiving_details(
        warehouse_profile_id=wh_id,
        is_grainrise=True,
        online_order_id=online_id,
    )
    status_key = _map_unlinked_online_order_display_status(
        row.get("online_status"),
        row.get("ordered_quantity"),
        receiving["total_received_raw"],
    )
    supplier_display = _compute_supplier_display_name(
        supplier_profile_id=row.get("supplier_profile_id"),
        registered_business_name=row.get("registered_business_name"),
        registered_organization_name=row.get("registered_organization_name"),
    )
    batch_no = str(row.get("batch_no") or "").strip() or f"ORDER-{online_id}"
    raw_qty = round(float(row.get("ordered_quantity") or 0.0), 2)
    set_by_name = (row.get("set_by_name") or "").strip() or "In Process"
    adjusted_by_name = (
        (row.get("adjusted_by_name") or "").strip()
        or (row.get("adjusted_by_username") or "").strip()
        or "Not Adjusted"
    )
    plain_desc = _strip_html_to_plain(row.get("product_description"))

    declined_info = None
    if status_key == "declined":
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT reason, created_at
                FROM warehouse_inbound_declined_reason
                WHERE warehouse_profile_id = %s
                  AND online_order_id = %s
                ORDER BY created_at DESC, inbound_rejection_id DESC
                LIMIT 1
                """,
                [wh_id, online_id],
            )
            drow = cursor.fetchone()

        if drow and drow[0]:
            declined_info = {
                "declined_by_role": "warehouse_manager",
                "declined_by_label": "Warehouse Manager",
                "reason": str(drow[0]).strip(),
                "declined_at_formatted": format_readable_date(drow[1]),
            }
        else:
            miller_reason, miller_declined_at = _extract_miller_decline_reason(
                wh_id,
                row.get("supplier_profile_id"),
                batch_no,
            )
            declined_info = {
                "declined_by_role": "miller_supplier",
                "declined_by_label": "GRAINRISE Miller Supplier",
                "reason": miller_reason,
                "declined_at_formatted": format_readable_date(miller_declined_at),
            }

    return {
        "id": f"mo-{online_id}",
        "order_ref": f"mo-{online_id}",
        "source_type": "miller_online_order",
        "purchase_request_id": None,
        "online_order_id": online_id,
        "batch_no": batch_no,
        "variant": str(row.get("product_name") or "").strip() or "Milled Rice",
        "supplier_name": supplier_display,
        "supplier_source": "grainrise",
        "supplier_source_label": "GRAINRISE Miller",
        "product_photo": row.get("product_image"),
        "product_photo_url": _resolve_photo_url(row.get("product_image")),
        "product_description": plain_desc,
        "ordered_quantity": raw_qty,
        "ordered_quantity_formatted": format_readable_qty(raw_qty),
        "expected_arrival_date": str(row.get("expected_arrival_date"))[:10]
        if row.get("expected_arrival_date")
        else None,
        "expected_arrival_date_formatted": format_readable_date(row.get("expected_arrival_date"))
        or "In Process",
        "created_at": row["created_at"].isoformat() if hasattr(row.get("created_at"), "isoformat") else None,
        "created_at_formatted": format_readable_date(row.get("created_at")) or "In Process",
        "updated_at": row["updated_at"].isoformat() if hasattr(row.get("updated_at"), "isoformat") else None,
        "updated_at_formatted": format_readable_date(row.get("updated_at")) or "In Process",
        "procurement_status": _format_display_status(status_key),
        "status": _format_display_status(status_key),
        "status_key": status_key,
        "miller_fulfillment_status": str(row.get("online_status") or "").strip() or None,
        "date_requirements": {
            "target_arrival_date": str(row.get("target_arrival_date"))[:10]
            if row.get("target_arrival_date")
            else None,
            "target_arrival_date_formatted": format_readable_date(row.get("target_arrival_date"))
            or "In Process",
            "required_by_date": str(row.get("required_by_date"))[:10]
            if row.get("required_by_date")
            else None,
            "required_by_date_formatted": format_readable_date(row.get("required_by_date"))
            or "In Process",
            "set_by": set_by_name,
            "adjusted_by": adjusted_by_name,
        },
        "procurement_receiving": receiving,
        "declined_info": declined_info,
    }

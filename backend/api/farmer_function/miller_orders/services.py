from decimal import Decimal, InvalidOperation
from django.db import connection, transaction


def confirm_farmer_miller_order(farmer_user_id, farm_profile_id, inbound_order_id, data):
    """
    Handle farmer confirmation for a Miller inbound order with atomic inventory validation & deduction.
    Validations:
      - Order status must still be 'ordered'
      - Order belongs to the authenticated Farmer
      - farm_product_id must reference an existing Farmer inventory product
      - Product must belong to the same farm_profile_id as the order
      - Product status must be 'active'
      - Available stock_quantity_kg must be >= ordered_quantity
      - Selling price per kg must be positive with max 2 decimal places
      - Terms remain optional
    If all validations pass:
      - Deducts ordered_quantity directly from existing_grainrise_farmer_products.stock_quantity_kg
      - Saves farmer_selling_price_per_kg and nullable farmer_terms
      - Updates inbound_order.status = 'farmer_confirmed'
      - All in ONE atomic transaction with row locking
    """
    raw_price = data.get("farmer_selling_price_per_kg")
    terms = str(data.get("farmer_terms") or "").strip() or None

    if raw_price is None or str(raw_price).strip() == "":
        raise ValueError("Selling price per KG is required.")

    clean_price_str = str(raw_price).strip().replace(",", "")
    try:
        price_dec = Decimal(clean_price_str)
    except (InvalidOperation, ValueError, TypeError):
        raise ValueError("Selling price per KG must be a valid numeric amount.")

    if price_dec <= Decimal("0"):
        raise ValueError("Selling price per KG must be a positive number greater than 0.")

    # Validate maximum 2 decimal places
    # If exponent is negative, absolute value is number of decimal digits
    if price_dec.as_tuple().exponent < -2:
        raise ValueError("Selling price per KG cannot have more than 2 decimal places.")

    with transaction.atomic():
        with connection.cursor() as cursor:
            # 1. Lock the order and verify ownership through farm_profile
            cursor.execute(
                """
                SELECT
                    io.inbound_order_id,
                    io.batch_no,
                    io.status,
                    io.farm_profile_id,
                    io.farm_product_id,
                    io.product_name,
                    io.ordered_quantity
                FROM inbound_order io
                JOIN farm_profile fprof ON fprof.farm_profile_id = io.farm_profile_id
                WHERE io.inbound_order_id = %s
                  AND fprof.user_id = %s
                FOR UPDATE
                """,
                [inbound_order_id, farmer_user_id],
            )
            order_row = cursor.fetchone()
            if not order_row:
                cursor.execute(
                    "SELECT inbound_order_id FROM inbound_order WHERE inbound_order_id = %s",
                    [inbound_order_id],
                )
                if cursor.fetchone():
                    raise PermissionError("Access denied: This order does not belong to your farm account.")
                raise ValueError("Order not found.")

            batch_no = order_row[1] or "—"
            current_status = str(order_row[2] or "").strip().lower()
            if current_status != "ordered":
                raise ValueError(
                    f"This order cannot be confirmed because its current status is '{current_status}'. Only 'ordered' orders can be confirmed."
                )

            order_farm_profile_id = order_row[3]
            farm_product_id = order_row[4]
            order_product_name = order_row[5] or "Rice Product"
            requested_qty = Decimal(str(order_row[6] or 0))

            # 2. Validate farm_product_id existence
            if not farm_product_id:
                return {
                    "success": False,
                    "code": "MISSING_PRODUCT",
                    "message": f"Order #{batch_no} does not reference a valid Farmer Inventory product.",
                    "inventory_validation": {
                        "error_type": "missing_product",
                        "reason": "This order does not reference an existing product in your inventory.",
                        "product_name": order_product_name,
                        "requested_quantity": float(requested_qty),
                        "available_quantity": 0.0,
                        "shortage": float(requested_qty),
                    },
                }

            # 3. Lock and validate existing_grainrise_farmer_products
            cursor.execute(
                """
                SELECT
                    farm_product_id,
                    farm_profile_id,
                    product_type,
                    rice_variety,
                    product_grade,
                    stock_quantity_kg,
                    product_status
                FROM existing_grainrise_farmer_products
                WHERE farm_product_id = %s
                FOR UPDATE
                """,
                [farm_product_id],
            )
            prod_row = cursor.fetchone()
            if not prod_row:
                return {
                    "success": False,
                    "code": "PRODUCT_NOT_FOUND",
                    "message": f"Requested product (ID {farm_product_id}) does not exist in your Farmer Inventory.",
                    "inventory_validation": {
                        "error_type": "not_found",
                        "reason": "The product requested by the miller does not exist in your Farmer Inventory.",
                        "product_name": order_product_name,
                        "requested_quantity": float(requested_qty),
                        "available_quantity": 0.0,
                        "shortage": float(requested_qty),
                    },
                }

            prod_farm_profile_id = prod_row[1]
            prod_type = prod_row[2] or ""
            prod_variety = prod_row[3] or ""
            prod_stock = Decimal(str(prod_row[5] or 0))
            prod_status = str(prod_row[6] or "").strip().lower()

            product_display_name = (
                f"{prod_variety} - {prod_type}".strip(" -")
                if (prod_variety or prod_type)
                else order_product_name
            )

            # 4. Validate same farm_profile_id
            if prod_farm_profile_id != order_farm_profile_id:
                return {
                    "success": False,
                    "code": "WRONG_FARM",
                    "message": "The inventory product belongs to a different farm than the order destination.",
                    "inventory_validation": {
                        "error_type": "wrong_farm",
                        "reason": "The inventory product belongs to a different farm than the order destination.",
                        "product_name": product_display_name,
                        "requested_quantity": float(requested_qty),
                        "available_quantity": float(prod_stock),
                        "shortage": float(requested_qty),
                    },
                }

            # 5. Validate product status is 'active'
            if prod_status != "active":
                return {
                    "success": False,
                    "code": "ARCHIVED_PRODUCT",
                    "message": f"The product '{product_display_name}' is currently {prod_status} in Farmer Inventory.",
                    "inventory_validation": {
                        "error_type": "archived",
                        "reason": f"The product '{product_display_name}' is currently {prod_status} in Farmer Inventory.",
                        "product_name": product_display_name,
                        "requested_quantity": float(requested_qty),
                        "available_quantity": float(prod_stock),
                        "shortage": float(requested_qty),
                    },
                }

            # 6. Validate stock availability
            if prod_stock <= Decimal("0"):
                return {
                    "success": False,
                    "code": "ZERO_STOCK",
                    "message": f"Requested product '{product_display_name}' has zero stock available in Farmer Inventory.",
                    "inventory_validation": {
                        "error_type": "zero_stock",
                        "reason": f"Requested product '{product_display_name}' currently has 0 kg available in Farmer Inventory.",
                        "product_name": product_display_name,
                        "requested_quantity": float(requested_qty),
                        "available_quantity": 0.0,
                        "shortage": float(requested_qty),
                    },
                }

            if prod_stock < requested_qty:
                shortage = requested_qty - prod_stock
                return {
                    "success": False,
                    "code": "INSUFFICIENT_STOCK",
                    "message": f"Insufficient stock for '{product_display_name}'. Requested: {requested_qty:,.2f} kg, Available: {prod_stock:,.2f} kg, Shortage: {shortage:,.2f} kg.",
                    "inventory_validation": {
                        "error_type": "insufficient_stock",
                        "reason": f"Your current available stock ({prod_stock:,.2f} kg) is less than the requested quantity ({requested_qty:,.2f} kg).",
                        "product_name": product_display_name,
                        "requested_quantity": float(requested_qty),
                        "available_quantity": float(prod_stock),
                        "shortage": float(shortage),
                    },
                }

            # 7. Deduct ordered_quantity directly from stock_quantity_kg
            cursor.execute(
                """
                UPDATE existing_grainrise_farmer_products
                SET stock_quantity_kg = stock_quantity_kg - %s,
                    updated_at = NOW()
                WHERE farm_product_id = %s
                  AND stock_quantity_kg >= %s
                """,
                [requested_qty, farm_product_id, requested_qty],
            )
            if cursor.rowcount == 0:
                raise ValueError("Simultaneous confirmation conflict: available stock has changed.")

            # 8. Save selling price, terms, and set status to 'farmer_confirmed'
            cursor.execute(
                """
                UPDATE inbound_order
                SET farmer_selling_price_per_kg = %s,
                    farmer_terms = %s,
                    status = 'farmer_confirmed',
                    updated_at = NOW()
                WHERE inbound_order_id = %s
                  AND status = 'ordered'
                """,
                [price_dec, terms, inbound_order_id],
            )
            if cursor.rowcount == 0:
                raise ValueError("Order response could not be saved. It may have already been responded to.")

            remaining_stock = prod_stock - requested_qty

    return {
        "success": True,
        "message": f"Miller order #{batch_no} confirmed successfully. {float(requested_qty):,.2f} kg deducted from Farmer Inventory.",
        "inbound_order_id": inbound_order_id,
        "status": "farmer_confirmed",
        "deducted_quantity": float(requested_qty),
        "remaining_stock": float(remaining_stock),
    }


def reject_farmer_miller_order(farmer_user_id, farm_profile_id, inbound_order_id, data):
    """
    Handle farmer rejection for a Miller inbound order.
    Saves:
      - status = 'farmer_declined'
      - Sends message to the Miller owner:
        "Your order of {product name}, {quantity} kg for {branch name} is declined due to: {reason}"
    Validates:
      - Reason: required multiline, non-whitespace
      - Status must be 'ordered'
      - Atomic update prevents duplicate submissions.
    """
    reason = str(data.get("reason") or "").strip()
    if not reason:
        raise ValueError("Rejection reason is required and cannot be empty.")

    message_id = None

    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT
                    io.inbound_order_id,
                    io.status,
                    io.product_name,
                    io.ordered_quantity,
                    sp.supplier_profile_id,
                    sp.business_name AS miller_branch_name,
                    sp.user_id AS miller_owner_user_id
                FROM inbound_order io
                JOIN farm_profile fprof ON fprof.farm_profile_id = io.farm_profile_id
                LEFT JOIN supplier_profiles sp ON sp.supplier_profile_id = io.supplier_profile_id
                WHERE io.inbound_order_id = %s
                  AND fprof.user_id = %s
                FOR UPDATE
                """,
                [inbound_order_id, farmer_user_id],
            )
            order_row = cursor.fetchone()
            if not order_row:
                cursor.execute(
                    "SELECT inbound_order_id FROM inbound_order WHERE inbound_order_id = %s",
                    [inbound_order_id],
                )
                if cursor.fetchone():
                    raise PermissionError("Access denied: This order does not belong to your farm account.")
                raise ValueError("Order not found.")

            current_status = str(order_row[1] or "").strip().lower()
            if current_status != "ordered":
                raise ValueError(
                    f"This order cannot be rejected because its current status is '{current_status}'. Only 'ordered' orders can be rejected."
                )

            product_name = order_row[2] or "Rice Product"
            ordered_quantity = order_row[3]
            supplier_profile_id = order_row[4]
            miller_branch_name = order_row[5] or "Miller Branch"
            miller_owner_user_id = order_row[6]

            # Format quantity for message
            try:
                qty_val = float(ordered_quantity or 0)
                if qty_val.is_integer():
                    formatted_qty = f"{int(qty_val):,}"
                else:
                    formatted_qty = f"{qty_val:,.2f}"
            except Exception:
                formatted_qty = str(ordered_quantity or 0)

            # Strict message template:
            # "Your order of {product name}, {quantity} kg for {branch name} is declined due to: {reason}"
            decline_message = (
                f"Your order of {product_name}, {formatted_qty} kg for {miller_branch_name} is declined due to: {reason}"
            )

            # Atomic status update
            cursor.execute(
                """
                UPDATE inbound_order
                SET status = 'farmer_declined',
                    updated_at = NOW()
                WHERE inbound_order_id = %s
                  AND status = 'ordered'
                """,
                [inbound_order_id],
            )
            if cursor.rowcount == 0:
                raise ValueError("Order response could not be saved. It may have already been responded to.")

            # Insert message to the Miller owner into messages table
            cursor.execute(
                """
                INSERT INTO messages (
                    sender_supplier_profile_id,
                    receiver_supplier_profile_id,
                    sender_user_id,
                    receiver_user_id,
                    sender_warehouse_profile_id,
                    receiver_warehouse_profile_id,
                    message_content,
                    message_attachment,
                    replied_to_message_id,
                    created_at
                ) VALUES (
                    NULL,
                    %s,
                    %s,
                    %s,
                    NULL,
                    NULL,
                    %s,
                    NULL,
                    NULL,
                    NOW()
                )
                """,
                [supplier_profile_id, farmer_user_id, miller_owner_user_id, decline_message],
            )
            message_id = cursor.lastrowid

    # Broadcast message event
    if message_id:
        try:
            from api.realtime.broadcast import broadcast_message_created
            broadcast_message_created(message_id)
        except Exception:
            pass

    return {
        "success": True,
        "message": "Miller order declined successfully.",
        "inbound_order_id": inbound_order_id,
        "status": "farmer_declined",
    }

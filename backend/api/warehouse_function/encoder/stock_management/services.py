from datetime import date, datetime
from decimal import Decimal, InvalidOperation
import os
from pathlib import Path
import re
import secrets

from django.conf import settings
from django.db import IntegrityError, connection, transaction
from django.utils import timezone

from .selectors import get_warehouse_encoder_product

ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB
MAX_ARCHIVE_REASON_LENGTH = 500
MAX_DESCRIPTION_TEXT_LENGTH = 1000
MAX_VARCHAR_LENGTH = 255


# ============================================================
# HELPER PARSERS & UTILITIES
# ============================================================

def _clean_text(value):
    """Strip string and return None if empty."""
    if value is None:
        return None
    val = str(value).strip()
    return val if val else None


def _strip_html_to_text(html_value):
    if not html_value:
        return ""
    stripped = re.sub(r"<[^>]*>", "", str(html_value))
    stripped = stripped.replace("&nbsp;", " ").replace("\u00a0", " ")
    return stripped.strip()


def _parse_date(value, field_name="Date", required=False):
    """Parse date from string or date object into YYYY-MM-DD."""
    if value is None or str(value).strip() == "":
        if required:
            raise ValueError(f"{field_name} is required.")
        return None

    if isinstance(value, datetime):
        return value.date().strftime("%Y-%m-%d")
    if isinstance(value, date):
        return value.strftime("%Y-%m-%d")

    val_str = str(value).strip()
    val_clean = val_str[:10]
    try:
        parsed = datetime.strptime(val_clean, "%Y-%m-%d").date()
        return parsed.strftime("%Y-%m-%d")
    except ValueError:
        raise ValueError(f"Invalid date format for {field_name}. Use YYYY-MM-DD.")


def _validate_future_date(date_val_or_str, field_name="Expiry date"):
    """Validate that the date is strictly in the future (date-only comparison)."""
    if not date_val_or_str:
        return
    if isinstance(date_val_or_str, str):
        parsed = datetime.strptime(date_val_or_str[:10], "%Y-%m-%d").date()
    elif isinstance(date_val_or_str, datetime):
        parsed = date_val_or_str.date()
    elif isinstance(date_val_or_str, date):
        parsed = date_val_or_str
    else:
        raise ValueError(f"Invalid date for {field_name}.")

    today = timezone.localtime(timezone.now()).date()
    if parsed <= today:
        raise ValueError(f"{field_name} must be a future date.")


def _validate_not_future_date(date_val_or_str, field_name="Date"):
    """Validate that the date is today or in the past (date-only comparison)."""
    if not date_val_or_str:
        return
    if isinstance(date_val_or_str, str):
        parsed = datetime.strptime(date_val_or_str[:10], "%Y-%m-%d").date()
    elif isinstance(date_val_or_str, datetime):
        parsed = date_val_or_str.date()
    elif isinstance(date_val_or_str, date):
        parsed = date_val_or_str
    else:
        raise ValueError(f"Invalid date for {field_name}.")

    today = timezone.localtime(timezone.now()).date()
    if parsed > today:
        raise ValueError(f"{field_name} cannot be in the future.")


def _parse_decimal(
    value,
    field_name="Value",
    required=False,
    min_value=None,
    strictly_positive=False,
):
    """Parse decimal number and validate bounds."""
    if value is None or str(value).strip() == "":
        if required:
            raise ValueError(f"{field_name} is required.")
        return None

    try:
        dec = Decimal(str(value).strip())
    except (InvalidOperation, TypeError, ValueError):
        raise ValueError(f"{field_name} must be a valid number.")

    if not dec.is_finite():
        raise ValueError(f"{field_name} must be a valid number.")

    if strictly_positive:
        if dec <= Decimal("0"):
            raise ValueError(f"{field_name} must be greater than 0.")
    elif min_value is not None and dec < Decimal(str(min_value)):
        raise ValueError(f"{field_name} cannot be negative.")

    return dec


def _validate_description(description_html):
    clean_desc = _clean_text(description_html)
    if not clean_desc:
        return None
    visible_text = _strip_html_to_text(clean_desc)
    if not visible_text:
        return None
    if len(visible_text) > MAX_DESCRIPTION_TEXT_LENGTH:
        raise ValueError(
            f"Product description cannot exceed {MAX_DESCRIPTION_TEXT_LENGTH} characters."
        )
    return clean_desc


def generate_warehouse_product_code(product_name, cursor=None):
    """
    Generate unique server-side manual product code matching Miller Encoder format:
    ADD - MMDDYYYY - HHMM - XXX
    XXX = first 3 alphabetical characters of product_name, uppercase.
    Handles collisions with -2, -3, ... against `warehouse_products`.
    """
    now = timezone.localtime(timezone.now())
    clean_name = str(product_name or "").strip()
    alpha_chars = [c.upper() for c in clean_name if c.isalpha()]
    if len(alpha_chars) >= 3:
        xxx = "".join(alpha_chars[:3])
    elif alpha_chars:
        xxx = "".join(alpha_chars).ljust(3, "X")
    else:
        xxx = "PRD"

    date_str = now.strftime("%m%d%Y")
    time_str = now.strftime("%H%M")
    base_code = f"ADD - {date_str} - {time_str} - {xxx}"
    code = base_code
    counter = 1

    def _code_exists(check_code):
        if cursor is not None:
            cursor.execute(
                "SELECT 1 FROM warehouse_products WHERE product_code = %s LIMIT 1",
                [check_code],
            )
            return cursor.fetchone() is not None
        with connection.cursor() as cur:
            cur.execute(
                "SELECT 1 FROM warehouse_products WHERE product_code = %s LIMIT 1",
                [check_code],
            )
            return cur.fetchone() is not None

    while _code_exists(code):
        counter += 1
        code = f"{base_code}-{counter}"

    return code


def save_warehouse_product_image_file(file_obj, warehouse_profile_id):
    """
    Validate and save an uploaded product image to:
    MEDIA_ROOT/warehouse_product_images/<warehouse_profile_id>/
    Returns POSIX relative path.
    """
    if not file_obj or not hasattr(file_obj, "chunks"):
        return None

    size = getattr(file_obj, "size", 0) or 0
    if size <= 0:
        raise ValueError("Uploaded product image file is empty.")
    if size > MAX_IMAGE_SIZE_BYTES:
        raise ValueError("Product image must not exceed 10 MB.")

    orig_name = getattr(file_obj, "name", "") or ""
    extension = os.path.splitext(orig_name)[1].lower()
    if extension not in ALLOWED_IMAGE_EXTENSIONS:
        raise ValueError(
            "Invalid product image format. Allowed formats: JPG, JPEG, PNG, WEBP, GIF."
        )

    content_type = str(getattr(file_obj, "content_type", "") or "").lower().strip()
    if content_type and not content_type.startswith("image/"):
        raise ValueError("Uploaded file must be a valid image.")

    unique_name = f"wh_prod_{secrets.token_hex(12)}{extension}"
    rel_directory = Path("warehouse_product_images") / str(warehouse_profile_id)
    abs_directory = Path(settings.MEDIA_ROOT) / rel_directory
    abs_directory.mkdir(parents=True, exist_ok=True)

    abs_file_path = abs_directory / unique_name
    with abs_file_path.open("wb") as destination:
        for chunk in file_obj.chunks():
            destination.write(chunk)

    return (rel_directory / unique_name).as_posix()


def delete_warehouse_product_image_file(rel_path):
    """
    Safely delete an uploaded warehouse product image file if stored locally.
    Enforces that the resolved target path is strictly inside
    `settings.MEDIA_ROOT/warehouse_product_images/`.
    Does not delete external URLs or base64 data URIs.
    """
    if not rel_path or not isinstance(rel_path, str):
        return

    clean_path = rel_path.strip()
    if not clean_path:
        return

    lower_path = clean_path.lower()
    if lower_path.startswith(("http://", "https://", "//", "data:")):
        return

    try:
        base_dir = (Path(settings.MEDIA_ROOT) / "warehouse_product_images").resolve()
        target_path = (Path(settings.MEDIA_ROOT) / clean_path).resolve()

        if not target_path.is_relative_to(base_dir) or target_path == base_dir:
            return

        if target_path.is_file():
            target_path.unlink()
    except Exception:
        pass


def _validate_registered_miller(cursor, supplier_profile_id):
    """Verify registered GRAINRISE Miller is eligible (active miller/miller_manager user)."""
    cursor.execute(
        """
        SELECT sp.supplier_profile_id
        FROM supplier_profiles sp
        INNER JOIN users u ON u.user_id = sp.user_id
        WHERE sp.supplier_profile_id = %s
          AND LOWER(TRIM(u.status)) = 'active'
          AND LOWER(TRIM(u.user_role)) IN ('miller', 'miller_manager')
        LIMIT 1
        """,
        [supplier_profile_id],
    )
    if not cursor.fetchone():
        raise ValueError(
            "Selected registered GRAINRISE Miller was not found or is inactive."
        )


def _validate_external_supplier(cursor, external_contact_id, warehouse_profile_id):
    """Verify Non-GRAINRISE supplier contact belongs to authenticated warehouse branch and is active."""
    cursor.execute(
        """
        SELECT warehouse_nongrainrise_supplier_contact_id
        FROM warehouse_nongrainrise_supplier_contacts
        WHERE warehouse_nongrainrise_supplier_contact_id = %s
          AND warehouse_profile_id = %s
          AND LOWER(TRIM(status)) = 'active'
        LIMIT 1
        """,
        [external_contact_id, warehouse_profile_id],
    )
    if not cursor.fetchone():
        raise ValueError(
            "Selected external supplier was not found, is inactive, or does not belong to your warehouse branch."
        )


# ============================================================
# SERVICES
# ============================================================

def create_manual_warehouse_product(
    *,
    warehouse_profile_id,
    supplier_profile_id=None,
    warehouse_nongrainrise_supplier_contact_id=None,
    product_name,
    stock_quantity,
    product_description=None,
    product_image=None,
    order_date=None,
    arrival_date=None,
    expiry_date=None,
    unit_cost=None,
    shelf_location=None,
):
    """
    Create a manual active stock product under the authenticated `warehouse_profile_id`.
    Enforces mutually exclusive supplier source:
    - EITHER `supplier_profile_id` (registered GRAINRISE Miller)
    - OR `warehouse_nongrainrise_supplier_contact_id` (branch-owned external supplier)
    Never both, never neither.

    Saves with `status = 'active'`, `archive_reason = NULL`,
    and `miller_online_receiving_id = NULL`.
    """
    if not warehouse_profile_id:
        raise ValueError("Warehouse profile ID is required.")

    has_miller = supplier_profile_id is not None and str(supplier_profile_id).strip() != ""
    has_external = (
        warehouse_nongrainrise_supplier_contact_id is not None
        and str(warehouse_nongrainrise_supplier_contact_id).strip() != ""
    )

    if has_miller and has_external:
        raise ValueError(
            "Specify either a registered GRAINRISE Miller or a Non-GRAINRISE external supplier, not both."
        )
    if not has_miller and not has_external:
        raise ValueError("Supplier selection is required.")

    supplier_profile_id_int = None
    external_contact_id_int = None

    if has_miller:
        try:
            supplier_profile_id_int = int(supplier_profile_id)
        except (TypeError, ValueError):
            raise ValueError("Invalid supplier_profile_id format.")
    else:
        try:
            external_contact_id_int = int(warehouse_nongrainrise_supplier_contact_id)
        except (TypeError, ValueError):
            raise ValueError("Invalid warehouse_nongrainrise_supplier_contact_id format.")

    # Validate product_name
    clean_product_name = _clean_text(product_name)
    if not clean_product_name:
        raise ValueError("Variant / Product name is required.")
    if len(clean_product_name) > MAX_VARCHAR_LENGTH:
        raise ValueError(f"Product name cannot exceed {MAX_VARCHAR_LENGTH} characters.")

    # Validate product_image
    clean_image = _clean_text(product_image)
    if not clean_image:
        raise ValueError("Product image is required.")

    # Validate dates
    parsed_order_date = _parse_date(order_date, "Order date", required=True)
    _validate_not_future_date(parsed_order_date, "Order date")

    parsed_arrival_date = _parse_date(arrival_date, "Arrival date", required=True)
    _validate_not_future_date(parsed_arrival_date, "Arrival date")

    parsed_expiry_date = _parse_date(expiry_date, "Expiry date", required=True)
    _validate_future_date(parsed_expiry_date, "Expiry date")

    # Validate stock_quantity & unit_cost
    parsed_stock = _parse_decimal(
        stock_quantity, "Stock quantity", required=True, strictly_positive=True
    )
    parsed_unit_cost = _parse_decimal(
        unit_cost, "Unit cost", required=True, strictly_positive=True
    )

    # Validate shelf_location
    clean_shelf = _clean_text(shelf_location)
    if not clean_shelf:
        raise ValueError("Shelf location is required.")
    if len(clean_shelf) > MAX_VARCHAR_LENGTH:
        raise ValueError(f"Shelf location cannot exceed {MAX_VARCHAR_LENGTH} characters.")

    # Validate optional description
    clean_description = _validate_description(product_description)

    with transaction.atomic():
        with connection.cursor() as cursor:
            if supplier_profile_id_int is not None:
                _validate_registered_miller(cursor, supplier_profile_id_int)
            else:
                _validate_external_supplier(
                    cursor, external_contact_id_int, warehouse_profile_id
                )

            product_code = generate_warehouse_product_code(
                clean_product_name, cursor=cursor
            )

            cursor.execute(
                """
                INSERT INTO warehouse_products (
                    warehouse_profile_id,
                    supplier_profile_id,
                    warehouse_nongrainrise_supplier_contact_id,
                    miller_online_receiving_id,
                    product_code,
                    product_name,
                    product_description,
                    product_image,
                    order_date,
                    arrival_date,
                    expiry_date,
                    stock_quantity,
                    unit_cost,
                    shelf_location,
                    archive_reason,
                    status
                ) VALUES (
                    %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s
                )
                """,
                [
                    warehouse_profile_id,
                    supplier_profile_id_int,
                    external_contact_id_int,
                    None,  # miller_online_receiving_id = NULL
                    product_code,
                    clean_product_name,
                    clean_description,
                    clean_image,
                    parsed_order_date,
                    parsed_arrival_date,
                    parsed_expiry_date,
                    parsed_stock,
                    parsed_unit_cost,
                    clean_shelf,
                    None,  # archive_reason = NULL
                    "active",
                ],
            )
            new_product_id = cursor.lastrowid

    return get_warehouse_encoder_product(warehouse_profile_id, new_product_id)


def update_active_warehouse_product(
    *,
    warehouse_profile_id,
    product_id,
    data,
):
    """
    Update an active warehouse stock product.

    Rules:
    - Product must belong strictly to authenticated `warehouse_profile_id`.
    - Only active products can be edited (archived products rejected).
    - Never modifies `product_code`, `warehouse_profile_id`,
      `miller_online_receiving_id`, `order_date`, `arrival_date`, or `status`.
    - Receiving-linked products (`miller_online_receiving_id IS NOT NULL`)
      preserve their original supplier identity and cannot switch suppliers.
    - Non-receiving-linked supplier updates enforce mutually exclusive
      `supplier_profile_id` vs `warehouse_nongrainrise_supplier_contact_id`.
    """
    if not warehouse_profile_id:
        raise ValueError("Warehouse profile ID is required.")

    old_image_to_delete = None

    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT
                    product_id,
                    status,
                    product_image,
                    supplier_profile_id,
                    warehouse_nongrainrise_supplier_contact_id,
                    miller_online_receiving_id
                FROM warehouse_products
                WHERE product_id = %s
                  AND warehouse_profile_id = %s
                FOR UPDATE
                """,
                [product_id, warehouse_profile_id],
            )
            row = cursor.fetchone()
            if not row:
                raise ValueError("Product not found.")

            current_status = str(row[1] or "").strip().lower()
            current_image = row[2]
            current_miller_id = row[3]
            current_external_id = row[4]
            receiving_id = row[5]

            if current_status == "archived":
                raise ValueError(
                    "Archived products cannot be modified. Please restore the product first."
                )
            if current_status != "active":
                raise ValueError(
                    f"Only products with active status can be edited (current status: {current_status})."
                )

            updates = []
            params = []

            # product_name
            if "product_name" in data:
                clean_name = _clean_text(data["product_name"])
                if not clean_name:
                    raise ValueError("Variant / Product name cannot be empty.")
                if len(clean_name) > MAX_VARCHAR_LENGTH:
                    raise ValueError(
                        f"Product name cannot exceed {MAX_VARCHAR_LENGTH} characters."
                    )
                updates.append("product_name = %s")
                params.append(clean_name)

            # product_description
            if "product_description" in data:
                clean_desc = _validate_description(data["product_description"])
                updates.append("product_description = %s")
                params.append(clean_desc)

            # product_image
            if "product_image" in data:
                new_image = _clean_text(data["product_image"])
                updates.append("product_image = %s")
                params.append(new_image)
                if current_image and new_image and current_image != new_image:
                    old_image_to_delete = current_image

            # NOTE: product_code, order_date, arrival_date, miller_online_receiving_id,
            # warehouse_profile_id, and status are IMMUTABLE here and ignored if sent.

            # expiry_date
            if "expiry_date" in data:
                parsed_exp = _parse_date(data["expiry_date"], "Expiry date", required=False)
                if parsed_exp is not None:
                    _validate_future_date(parsed_exp, "Expiry date")
                updates.append("expiry_date = %s")
                params.append(parsed_exp)

            # stock_quantity
            if "stock_quantity" in data:
                parsed_stock = _parse_decimal(
                    data["stock_quantity"],
                    "Stock quantity",
                    required=True,
                    strictly_positive=True,
                )
                updates.append("stock_quantity = %s")
                params.append(parsed_stock)

            # unit_cost
            if "unit_cost" in data:
                parsed_cost = _parse_decimal(
                    data["unit_cost"],
                    "Unit cost",
                    required=False,
                    strictly_positive=True,
                )
                updates.append("unit_cost = %s")
                params.append(parsed_cost)

            # shelf_location
            if "shelf_location" in data:
                clean_shelf = _clean_text(data["shelf_location"])
                if clean_shelf and len(clean_shelf) > MAX_VARCHAR_LENGTH:
                    raise ValueError(
                        f"Shelf location cannot exceed {MAX_VARCHAR_LENGTH} characters."
                    )
                updates.append("shelf_location = %s")
                params.append(clean_shelf)

            # Supplier update: mutually exclusive supplier_profile_id vs warehouse_nongrainrise_supplier_contact_id
            raw_miller = data.get("supplier_profile_id")
            raw_external = data.get("warehouse_nongrainrise_supplier_contact_id")
            has_miller = (
                "supplier_profile_id" in data
                and raw_miller is not None
                and str(raw_miller).strip() != ""
            )
            has_external = (
                "warehouse_nongrainrise_supplier_contact_id" in data
                and raw_external is not None
                and str(raw_external).strip() != ""
            )

            if has_miller and has_external:
                raise ValueError(
                    "Specify either a registered GRAINRISE Miller or a Non-GRAINRISE external supplier, not both."
                )

            if has_miller or has_external:
                if has_miller:
                    try:
                        new_miller_id = int(raw_miller)
                    except (TypeError, ValueError):
                        raise ValueError("Invalid supplier_profile_id format.")
                    new_external_id = None
                else:
                    try:
                        new_external_id = int(raw_external)
                    except (TypeError, ValueError):
                        raise ValueError(
                            "Invalid warehouse_nongrainrise_supplier_contact_id format."
                        )
                    new_miller_id = None

                supplier_changed = (
                    new_miller_id != current_miller_id
                    or new_external_id != current_external_id
                )

                if supplier_changed:
                    if receiving_id is not None:
                        raise ValueError(
                            "Supplier cannot be changed for receiving-linked inventory records."
                        )
                    if new_miller_id is not None:
                        _validate_registered_miller(cursor, new_miller_id)
                        updates.append("supplier_profile_id = %s")
                        params.append(new_miller_id)
                        updates.append("warehouse_nongrainrise_supplier_contact_id = NULL")
                    else:
                        _validate_external_supplier(
                            cursor, new_external_id, warehouse_profile_id
                        )
                        updates.append("warehouse_nongrainrise_supplier_contact_id = %s")
                        params.append(new_external_id)
                        updates.append("supplier_profile_id = NULL")
            elif (
                "supplier_profile_id" in data
                and "warehouse_nongrainrise_supplier_contact_id" in data
            ):
                raise ValueError("Supplier cannot be empty.")

            if not updates:
                return get_warehouse_encoder_product(warehouse_profile_id, product_id)

            params.extend([product_id, warehouse_profile_id])
            sql = f"""
                UPDATE warehouse_products
                SET {', '.join(updates)}
                WHERE product_id = %s
                  AND warehouse_profile_id = %s
            """
            cursor.execute(sql, params)

    if old_image_to_delete:
        delete_warehouse_product_image_file(old_image_to_delete)

    return get_warehouse_encoder_product(warehouse_profile_id, product_id)


def archive_warehouse_product(
    *,
    warehouse_profile_id,
    product_id,
    reason,
):
    """
    Archive an active warehouse product with a mandatory reason (max 500 chars).
    Only active products can be archived.
    """
    if not warehouse_profile_id:
        raise ValueError("Warehouse profile ID is required.")

    clean_reason = _clean_text(reason)
    if not clean_reason:
        raise ValueError("Archive reason is required.")
    if len(clean_reason) > MAX_ARCHIVE_REASON_LENGTH:
        raise ValueError(
            f"Archive reason cannot exceed {MAX_ARCHIVE_REASON_LENGTH} characters."
        )

    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT product_id, status
                FROM warehouse_products
                WHERE product_id = %s
                  AND warehouse_profile_id = %s
                FOR UPDATE
                """,
                [product_id, warehouse_profile_id],
            )
            row = cursor.fetchone()
            if not row:
                raise ValueError("Product not found.")

            current_status = str(row[1] or "").strip().lower()
            if current_status == "archived":
                raise ValueError("Product is already archived.")
            if current_status != "active":
                raise ValueError(
                    f"Only active products can be archived (current status: {current_status})."
                )

            cursor.execute(
                """
                UPDATE warehouse_products
                SET status = 'archived',
                    archive_reason = %s
                WHERE product_id = %s
                  AND warehouse_profile_id = %s
                """,
                [clean_reason, product_id, warehouse_profile_id],
            )

    return get_warehouse_encoder_product(warehouse_profile_id, product_id)


def restore_warehouse_product(
    *,
    warehouse_profile_id,
    product_id,
):
    """
    Restore an archived warehouse product back to active status.
    Only archived products can be restored.
    Sets `status = 'active'` and `archive_reason = NULL`.
    """
    if not warehouse_profile_id:
        raise ValueError("Warehouse profile ID is required.")

    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT product_id, status
                FROM warehouse_products
                WHERE product_id = %s
                  AND warehouse_profile_id = %s
                FOR UPDATE
                """,
                [product_id, warehouse_profile_id],
            )
            row = cursor.fetchone()
            if not row:
                raise ValueError("Product not found.")

            current_status = str(row[1] or "").strip().lower()
            if current_status != "archived":
                raise ValueError(
                    f"Only archived products can be restored (current status: {current_status})."
                )

            cursor.execute(
                """
                UPDATE warehouse_products
                SET status = 'active',
                    archive_reason = NULL
                WHERE product_id = %s
                  AND warehouse_profile_id = %s
                """,
                [product_id, warehouse_profile_id],
            )

    return get_warehouse_encoder_product(warehouse_profile_id, product_id)


def delete_archived_warehouse_product(
    *,
    warehouse_profile_id,
    product_id,
):
    """
    Permanently delete an archived warehouse product.

    Rules:
    - Archived products only (`LOWER(TRIM(status)) == 'archived'`).
    - Validates strict branch ownership.
    - Blocks deletion if linked to receiving history (`miller_online_receiving_id`)
      or referenced by sales/orders/ratings (`warehouse_ftf_sales`,
      `warehouse_online_customer`, `warehouse_online_orders_rating`) to preserve
      historical transaction integrity.
    - Safely removes local product image inside `warehouse_product_images/` after delete.
    """
    if not warehouse_profile_id:
        raise ValueError("Warehouse profile ID is required.")

    product_image_path = None

    try:
        with transaction.atomic():
            with connection.cursor() as cursor:
                cursor.execute(
                    """
                    SELECT product_id, status, product_image, miller_online_receiving_id
                    FROM warehouse_products
                    WHERE product_id = %s
                      AND warehouse_profile_id = %s
                    FOR UPDATE
                    """,
                    [product_id, warehouse_profile_id],
                )
                row = cursor.fetchone()
                if not row:
                    raise ValueError("Product not found.")

                current_status = str(row[1] or "").strip().lower()
                if current_status != "archived":
                    raise ValueError(
                        f"Permanent deletion is only allowed for archived products (current status: {current_status})."
                    )

                product_image_path = row[2]
                receiving_id = row[3]

                if receiving_id is not None:
                    raise ValueError(
                        "Cannot permanently delete this product because it is linked to a supplier receiving history record."
                    )

                # Check referencing transaction tables before DELETE
                dependency_checks = [
                    (
                        "SELECT 1 FROM warehouse_ftf_sales WHERE warehouse_product_id = %s LIMIT 1",
                        "Cannot permanently delete this product because it is referenced by point-of-sale transaction records.",
                    ),
                    (
                        "SELECT 1 FROM warehouse_online_customer WHERE warehouse_product_id = %s LIMIT 1",
                        "Cannot permanently delete this product because it is referenced by online customer order records.",
                    ),
                    (
                        "SELECT 1 FROM warehouse_online_orders_rating WHERE warehouse_product_id = %s LIMIT 1",
                        "Cannot permanently delete this product because it is referenced by customer order rating records.",
                    ),
                ]
                for check_sql, err_msg in dependency_checks:
                    cursor.execute(check_sql, [product_id])
                    if cursor.fetchone():
                        raise ValueError(err_msg)

                cursor.execute(
                    """
                    DELETE FROM warehouse_products
                    WHERE product_id = %s
                      AND warehouse_profile_id = %s
                    """,
                    [product_id, warehouse_profile_id],
                )
    except IntegrityError:
        raise ValueError(
            "Cannot permanently delete this product because it is referenced by existing warehouse transaction records."
        )

    if product_image_path:
        delete_warehouse_product_image_file(product_image_path)

    return {"product_id": product_id, "deleted": True}

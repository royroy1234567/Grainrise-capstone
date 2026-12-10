import base64
import logging
import os
import re
import secrets
from pathlib import Path

from django.conf import settings
from django.utils import timezone

from api.miller_employees_function.miller_procurement.receiving_orders.services import (
    extract_contact_initials,
)
from api.miller_employees_function.miller_encoder.request_order.services import (
    _ensure_unique_batch_no,
)

logger = logging.getLogger(__name__)

_DATA_URL_RE = re.compile(
    r"^data:(image/(?:png|jpeg|jpg|webp|svg\+xml));base64,(.+)$",
    re.IGNORECASE | re.DOTALL,
)

_MIME_TO_EXT = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/webp": ".webp",
    "image/svg+xml": ".svg",
}


_IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".svg"}

_CURSIVE_TEXT_ONLY_SVG_RE = re.compile(r"<text\b", re.IGNORECASE)
_SVG_STROKE_ELEMENTS_RE = re.compile(
    r"<(?:path|polyline|polygon|line|circle|ellipse|rect|image)\b",
    re.IGNORECASE,
)


def _is_legacy_cursive_text_svg(data_url):
    """
    Detect legacy seeded placeholder SVGs that contain only a <text> element
    (e.g. font-family="cursive">Desmond Farm</text>) and no drawn strokes.
    """
    match = _DATA_URL_RE.match(data_url)
    if not match or match.group(1).lower() != "image/svg+xml":
        return False
    try:
        decoded = base64.b64decode(match.group(2).strip()).decode("utf-8", errors="ignore")
    except Exception:
        return True
    has_text = bool(_CURSIVE_TEXT_ONLY_SVG_RE.search(decoded))
    has_strokes = bool(_SVG_STROKE_ELEMENTS_RE.search(decoded))
    return has_text and not has_strokes


def is_valid_drawn_signature_input(value):
    """
    Validate that an incoming signature submission is an authentic drawn image
    (base64 data URL with non-empty decodable bytes or an existing stored
    signature image file under MEDIA_ROOT/contract_signatures/).
    """
    if not value:
        return False
    trimmed = str(value).strip()
    if not trimmed:
        return False

    if trimmed.startswith("/media/contract_signatures/"):
        rel = trimmed[len("/media/"):]
        abs_path = Path(settings.MEDIA_ROOT) / rel
        return abs_path.is_file() and abs_path.suffix.lower() in _IMAGE_EXTENSIONS

    match = _DATA_URL_RE.match(trimmed)
    if not match:
        return False
    if _is_legacy_cursive_text_svg(trimmed):
        return False
    try:
        raw_bytes = base64.b64decode(match.group(2).strip(), validate=True)
    except Exception:
        return False
    return bool(raw_bytes) and len(raw_bytes) <= 15 * 1024 * 1024


def require_drawn_signature(value, *, label="Electronic signature"):
    """Enforce that a required electronic signature is an authentic drawn image."""
    if not is_valid_drawn_signature_input(value):
        raise ValueError(f"{label} must be a valid drawn signature image.")
    return str(value).strip()


def resolve_signature_info(raw_value, signed_at=None):
    """
    Inspect a stored contract/application signature value without mutating DB.
    Never converts plain text (e.g. 'Approved by Riggie Grains') into a fake
    /media/... URL, and identifies missing files or legacy cursive-text SVGs as
    'unavailable' so the UI and PDF render clean placeholders instead of broken
    images or fabricated cursive names.

    Returns dict:
        {
            "url": str | None,
            "status": "signed" | "unavailable" | "not_signed",
            "has_valid_image": bool,
            "signed_at": serialized timestamp or None,
        }
    """
    ser_signed_at = (
        signed_at.isoformat() if hasattr(signed_at, "isoformat") else signed_at
    )

    if not raw_value:
        return {
            "url": None,
            "status": "not_signed",
            "has_valid_image": False,
            "signed_at": None,
        }

    trimmed = str(raw_value).strip()
    if not trimmed:
        return {
            "url": None,
            "status": "not_signed",
            "has_valid_image": False,
            "signed_at": None,
        }

    # 1. Inline base64 data URL
    match = _DATA_URL_RE.match(trimmed)
    if match:
        if _is_legacy_cursive_text_svg(trimmed):
            return {
                "url": None,
                "status": "unavailable",
                "has_valid_image": False,
                "signed_at": ser_signed_at,
            }
        try:
            raw_bytes = base64.b64decode(match.group(2).strip(), validate=True)
            if raw_bytes:
                return {
                    "url": trimmed,
                    "status": "signed",
                    "has_valid_image": True,
                    "signed_at": ser_signed_at,
                }
        except Exception:
            pass
        return {
            "url": None,
            "status": "unavailable",
            "has_valid_image": False,
            "signed_at": ser_signed_at,
        }

    # 2. Absolute HTTP(S) image URL
    if trimmed.startswith(("http://", "https://")):
        return {
            "url": trimmed,
            "status": "signed",
            "has_valid_image": True,
            "signed_at": ser_signed_at,
        }

    # 3. Relative media image path (must have a known image extension & no spaces/sentences)
    clean_rel = trimmed.lstrip("/")
    while clean_rel.startswith("media/"):
        clean_rel = clean_rel[6:]
    ext = os.path.splitext(clean_rel)[1].lower()
    if ext in _IMAGE_EXTENSIONS and " " not in clean_rel:
        abs_path = Path(settings.MEDIA_ROOT) / clean_rel
        if abs_path.is_file():
            return {
                "url": f"/media/{clean_rel}",
                "status": "signed",
                "has_valid_image": True,
                "signed_at": ser_signed_at,
            }
        return {
            "url": None,
            "status": "unavailable",
            "has_valid_image": False,
            "signed_at": ser_signed_at,
        }

    # 4. Plain text values (e.g. historical 'Approved by ...' or legacy text)
    # Never treat fabricated approval text as a signed handwritten image.
    lower_text = trimmed.lower()
    if lower_text.startswith("approved by "):
        return {
            "url": None,
            "status": "not_signed",
            "has_valid_image": False,
            "signed_at": None,
        }

    return {
        "url": None,
        "status": "unavailable",
        "has_valid_image": False,
        "signed_at": ser_signed_at,
    }


def resolve_media_url(path_value):
    """Normalize a stored media path or URL for frontend consumption."""
    if not path_value:
        return None
    trimmed = str(path_value).strip()
    if not trimmed:
        return None
    if (
        trimmed.startswith("http://")
        or trimmed.startswith("https://")
        or trimmed.startswith("//")
        or trimmed.startswith("data:")
    ):
        return trimmed
    clean = trimmed.lstrip("/")
    while clean.startswith("media/"):
        clean = clean[6:]
    return f"/media/{clean}"


def persist_image_or_signature(value, *, subfolder, owner_id, max_inline_len=480):
    """
    Safely persist a base64 data URL image/signature to MEDIA_ROOT when it
    would exceed varchar(500) columns, returning a compact `/media/...` path.
    Short inline data URLs (e.g. tiny SVGs) and existing URLs/paths <= 500 chars
    are preserved cleanly.
    """
    if value is None:
        return None

    # Handle Django UploadedFile objects (multipart uploads)
    if hasattr(value, "chunks"):
        orig_name = getattr(value, "name", "") or ""
        ext = os.path.splitext(orig_name)[1].lower()
        if ext not in {".png", ".jpg", ".jpeg", ".webp"}:
            raise ValueError("Uploaded image must be PNG, JPG, or WEBP.")
        unique_name = f"{secrets.token_hex(16)}{ext}"
        rel_dir = Path(subfolder) / str(owner_id)
        abs_dir = Path(settings.MEDIA_ROOT) / rel_dir
        abs_dir.mkdir(parents=True, exist_ok=True)
        abs_path = abs_dir / unique_name
        with abs_path.open("wb") as dest:
            for chunk in value.chunks():
                dest.write(chunk)
        return f"/media/{(rel_dir / unique_name).as_posix()}"

    trimmed = str(value).strip()
    if not trimmed:
        return None

    match = _DATA_URL_RE.match(trimmed)
    if match:
        always_disk = str(subfolder or "").replace("\\", "/").startswith("contract_signatures")
        if not always_disk and len(trimmed) <= max_inline_len:
            return trimmed
        mime = match.group(1).lower()
        b64_data = match.group(2).strip()
        ext = _MIME_TO_EXT.get(mime, ".png")
        try:
            raw_bytes = base64.b64decode(b64_data, validate=True)
        except Exception as exc:
            raise ValueError("Invalid image/signature data encoding.") from exc
        if not raw_bytes:
            raise ValueError("Image/signature payload is empty.")
        if len(raw_bytes) > 15 * 1024 * 1024:
            raise ValueError("Image/signature exceeds 15 MB limit.")

        unique_name = f"{secrets.token_hex(16)}{ext}"
        rel_dir = Path(subfolder) / str(owner_id)
        abs_dir = Path(settings.MEDIA_ROOT) / rel_dir
        abs_dir.mkdir(parents=True, exist_ok=True)
        abs_path = abs_dir / unique_name
        abs_path.write_bytes(raw_bytes)
        return f"/media/{(rel_dir / unique_name).as_posix()}"

    if len(trimmed) <= 500:
        return trimmed

    raise ValueError("Image or signature value exceeds maximum supported length.")


def save_offer_signature_file(bidding_offer_id, signature_value):
    """
    Persist a Miller's bidding offer signature deterministically under MEDIA_ROOT
    so it can be displayed on offer edit/details and carried into the finalized
    contract when the Farmer accepts the offer (without altering the existing
    `existing_grainrise_farmer_bidding_offers` table schema).
    """
    if not bidding_offer_id or not signature_value:
        return None

    trimmed = str(signature_value).strip()
    if not trimmed:
        return None

    # If already referencing our stored offer signature file, keep it.
    if trimmed.startswith("/media/contract_signatures/offers/"):
        return trimmed

    match = _DATA_URL_RE.match(trimmed)
    if not match:
        return trimmed if len(trimmed) <= 500 else None

    mime = match.group(1).lower()
    b64_data = match.group(2).strip()
    ext = _MIME_TO_EXT.get(mime, ".png")
    try:
        raw_bytes = base64.b64decode(b64_data, validate=True)
    except Exception as exc:
        raise ValueError("Invalid electronic signature format.") from exc

    rel_dir = Path("contract_signatures") / "offers"
    abs_dir = Path(settings.MEDIA_ROOT) / rel_dir
    abs_dir.mkdir(parents=True, exist_ok=True)

    # Remove older extension variants for the same offer if replaced
    for old_ext in (".png", ".jpg", ".webp", ".svg"):
        old_file = abs_dir / f"offer_{bidding_offer_id}{old_ext}"
        if old_file.is_file() and old_ext != ext:
            try:
                old_file.unlink()
            except OSError:
                pass

    filename = f"offer_{bidding_offer_id}{ext}"
    (abs_dir / filename).write_bytes(raw_bytes)
    return f"/media/{(rel_dir / filename).as_posix()}"


def get_offer_signature_url(bidding_offer_id):
    """Return the `/media/...` URL of a saved offer signature if present on disk."""
    if not bidding_offer_id:
        return None
    rel_dir = Path("contract_signatures") / "offers"
    abs_dir = Path(settings.MEDIA_ROOT) / rel_dir
    for ext in (".png", ".jpg", ".webp", ".svg"):
        candidate = abs_dir / f"offer_{bidding_offer_id}{ext}"
        if candidate.is_file():
            return f"/media/{(rel_dir / candidate.name).as_posix()}"
    return None


def extract_first3_farm(farm_name):
    """
    Extract the first 3 alphabetic letters of the farm name (uppercase).
    Falls back to alphanumeric characters and pads with 'X' if shorter than 3.
    """
    raw = str(farm_name or "").strip()
    alpha_only = "".join(ch for ch in raw if ch.isalpha()).upper()
    if len(alpha_only) >= 3:
        return alpha_only[:3]
    alnum_only = "".join(ch for ch in raw if ch.isalnum()).upper()
    if len(alnum_only) >= 3:
        return alnum_only[:3]
    source = alpha_only or alnum_only or "FRM"
    return source.ljust(3, "X")


def generate_contract_receivable_batch_number(
    cursor,
    *,
    farmer_name,
    farm_name,
    branch_name,
    completed_at=None,
):
    """
    Generate the Procurement Receivable batch number for a completed Farmer contract:
        [Farmer Name Initials]-[First 3 Letters of Farm Name]-[Receiving Miller Branch]-[MMDDYYYY]-[HHMM]

    Rules:
    - Uses local Philippine time (`timezone.localtime`) for MMDDYYYY and HHMM.
    - Uses existing `extract_contact_initials` for Farmer Name Initials.
    - Uses the actual Miller branch identifier (`supplier_profiles.business_name`)
      without inventing an abbreviation.
    - Checks uniqueness against `inbound_order.batch_no` (`uq_inbound_order_batch_no`)
      using the existing `_ensure_unique_batch_no` convention only on collision.
    """
    dt = completed_at or timezone.localtime(timezone.now())
    if timezone.is_aware(dt):
        dt = timezone.localtime(dt)

    farmer_initials = extract_contact_initials(farmer_name) if str(farmer_name or "").strip() else "FM"
    farm_first3 = extract_first3_farm(farm_name)

    # Preserve exact branch business_name (trimmed, single spaces); never invent an abbreviation.
    clean_branch = re.sub(r"\s+", " ", str(branch_name or "").strip()) or "Miller Branch"

    mmddyyyy = dt.strftime("%m%d%Y")
    hhmm = dt.strftime("%H%M")

    # Ensure total fits within inbound_order.batch_no VARCHAR(100) (reserving 4 chars for collision safety)
    fixed_len = len(farmer_initials) + len(farm_first3) + len(mmddyyyy) + len(hhmm) + 4
    max_branch_len = max(1, 96 - fixed_len)
    if len(clean_branch) > max_branch_len:
        clean_branch = clean_branch[:max_branch_len].strip()

    base_batch = f"{farmer_initials}-{farm_first3}-{clean_branch}-{mmddyyyy}-{hhmm}"
    return _ensure_unique_batch_no(cursor, base_batch)

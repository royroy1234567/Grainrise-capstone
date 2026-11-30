import base64
import gc
import hashlib
import hmac
import json
import logging
import os
import re
import secrets
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta
from django.utils import timezone

from django.conf import settings
from django.db import connection, transaction
from django.core.cache import cache
from django.core.mail import EmailMultiAlternatives
from django.utils.html import escape
from rest_framework import status as http_status
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .models import PartnershipInquiry

logger = logging.getLogger(__name__)


ALLOWED_PARTNER_ROLES = {"miller", "warehouse", "retailer", "farmer"}
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".pdf"}
MAX_FILE_BYTES = 5 * 1024 * 1024
MAX_MESSAGE_LENGTH = 2000
VERIFICATION_TOKEN_TTL_SECONDS = 24 * 3600
RESEND_COOLDOWN_SECONDS = 60

ROLE_LABELS = {
    "miller": "Miller / Supplier",
    "warehouse": "Warehouse Owner",
    "retailer": "Retailer",
    "farmer": "Farmer",
}

SMS_OTP_TTL_SECONDS = 24 * 3600  # Exactly 24 hours (86,400 seconds)
SMS_RESEND_COOLDOWN_SECONDS = 60
MAX_SMS_RESEND_COUNT = 5

def _validate_and_normalize_phone(raw_phone):
    if not raw_phone:
        return None
    cleaned = re.sub(r"[\s\-\(\)]", "", str(raw_phone).strip())
    if re.match(r"^09\d{9}$", cleaned):
        return "+63" + cleaned[1:]
    if re.match(r"^\+639\d{9}$", cleaned):
        return cleaned
    if re.match(r"^639\d{9}$", cleaned):
        return "+" + cleaned
    return None

def _sanitize_message(raw_message):
    if not raw_message:
        return ""
    text = str(raw_message).replace("\r\n", "\n").replace("\r", "\n")
    return re.sub(r"\n{3,}", "\n\n", text).strip()

def _generate_verification_token():
    raw_token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    return raw_token, token_hash

def _validate_and_save_document(uploaded_file, inquiry_id, prefix="doc"):
    if not uploaded_file:
        return None
    if uploaded_file.size > MAX_FILE_BYTES:
        raise ValueError("Document file size must not exceed 5 MB.")
    _, ext = os.path.splitext(uploaded_file.name.lower())
    if ext not in ALLOWED_EXTENSIONS:
        raise ValueError(f"Unsupported file extension '{ext}'. Allowed: JPG, PNG, WEBP, PDF.")
    
    unique_suffix = secrets.token_hex(16)
    filename = f"{prefix}_{unique_suffix}{ext}"
    rel_dir = os.path.join("partnership_documents", str(inquiry_id))
    abs_dir = os.path.join(settings.MEDIA_ROOT, rel_dir)
    os.makedirs(abs_dir, exist_ok=True)
    abs_path = os.path.join(abs_dir, filename)

    try:
        uploaded_file.seek(0)
    except Exception:
        pass

    with open(abs_path, "wb") as dest:
        for chunk in uploaded_file.chunks():
            dest.write(chunk)

    try:
        uploaded_file.seek(0)
    except Exception:
        pass

    return os.path.join(rel_dir, filename).replace("\\", "/")


# ============================================================
# OCR ENGINE & NAME VS ID VALIDATION
# ============================================================

ID_KEYWORDS = {
    "republic", "philippines", "pilipinas", "driver", "license", "licence",
    "identification", "identity", "card", "passport", "postal", "voter",
    "surname", "name", "pangalan", "apelyido", "given", "middle", "birth",
    "sex", "philsys", "umid", "sss", "prc", "republika", "komisyon",
    "department", "kagawaran", "republica", "social", "security", "system",
    "national", "bureau", "internal", "revenue", "tin", "philhealth",
}

OCR_MAX_SIDE = 960
_RAPID_OCR_ENGINE = None


def _load_id_ocr_dependencies():
    global _RAPID_OCR_ENGINE

    try:
        import pymupdf
        from PIL import Image, ImageEnhance, ImageFilter, ImageOps
        from rapidocr import RapidOCR
    except ImportError as exc:
        logger.error("OCR dependencies missing: %s", exc)
        return None, None, None, None, None, None

    try:
        if _RAPID_OCR_ENGINE is None:
            logger.info("Initializing RapidOCR engine once...")
            _RAPID_OCR_ENGINE = RapidOCR(
                params={
                    # Keep the OCR pipeline small enough for Render's 512 MB instance.
                    "Global.use_cls": False,
                    "Global.max_side_len": OCR_MAX_SIDE,
                    "Rec.rec_batch_num": 1,
                    "Cls.cls_batch_num": 1,
                    "EngineConfig.onnxruntime.intra_op_num_threads": 1,
                    "EngineConfig.onnxruntime.inter_op_num_threads": 1,
                    "EngineConfig.onnxruntime.enable_cpu_mem_arena": False,
                }
            )

        ocr_engine = _RAPID_OCR_ENGINE

    except Exception as exc:
        logger.exception("Failed to initialize RapidOCR: %s", exc)
        return None, None, None, None, None, None

    return pymupdf, ocr_engine, Image, ImageEnhance, ImageFilter, ImageOps


def _run_rapidocr(ocr_engine, image):
    """Run OCR with the orientation classifier forcibly disabled."""
    result = None
    try:
        # Passing use_cls=False here is intentional. It prevents RapidOCR from
        # lazily loading the classifier model even if a package/default config
        # differs from our constructor parameters.
        result = ocr_engine(image, use_cls=False)
        texts = getattr(result, "txts", None)

        if texts:
            return "\n".join(str(text) for text in texts if text)

        return ""

    except Exception as exc:
        logger.exception("RapidOCR failed: %s", exc)
        return ""

    finally:
        result = None
        gc.collect()


def _prepare_image_for_id_ocr(image, ImageOps, ImageEnhance, ImageFilter):
    """
    Prepare a government ID image for OCR with lower memory usage.

    Important:
    - Never upscale.
    - Do NOT close the source image here because it may still be backed
      by Django's uploaded file and is needed later for permanent saving.
    """

    try:
        image.draft("RGB", (OCR_MAX_SIDE, OCR_MAX_SIDE))
    except Exception:
        pass

    # Downscale only.
    image.thumbnail((OCR_MAX_SIDE, OCR_MAX_SIDE))

    # Convert to grayscale for lower memory usage.
    gray = ImageOps.grayscale(image)

    # Lightweight preprocessing only.
    processed = ImageOps.autocontrast(gray)

    if processed is not gray:
        try:
            gray.close()
        except Exception:
            pass

    return processed


def _get_uploaded_file_hash(uploaded_file):
    try:
        uploaded_file.seek(0)
        hasher = hashlib.sha256()
        for chunk in uploaded_file.chunks():
            hasher.update(chunk)
        uploaded_file.seek(0)
        return hasher.hexdigest()
    except Exception:
        return None


def _extract_text_from_id_file(uploaded_file):
    file_hash = _get_uploaded_file_hash(uploaded_file)
    if file_hash:
        cached_text = cache.get(f"grainrise:id_ocr:{file_hash}")
        if cached_text is not None:
            logger.info("OCR cache hit for file hash %s (%d chars)", file_hash[:12], len(cached_text))
            return cached_text

    (
        pymupdf,
        ocr_engine,
        Image,
        ImageEnhance,
        ImageFilter,
        ImageOps,
    ) = _load_id_ocr_dependencies()

    if not ocr_engine:
        return ""

    filename = getattr(uploaded_file, "name", "") or ""
    _, ext = os.path.splitext(filename.lower())
    results = []

    try:
        uploaded_file.seek(0)

        if ext == ".pdf":
            pdf_bytes = uploaded_file.read()
            doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
            del pdf_bytes

            try:
                # Government-ID PDFs should not require scanning a long file.
                max_pages = min(len(doc), 2)

                for page_index in range(max_pages):
                    page = doc[page_index]
                    text = page.get_text("text") or ""

                    # Prefer embedded PDF text when available.
                    if len(text.strip()) >= 50:
                        results.append(text)
                        continue

                    # Lower render scale than the previous 2.5x to save RAM.
                    matrix = pymupdf.Matrix(1.25, 1.25)
                    pix = page.get_pixmap(matrix=matrix, alpha=False)

                    pil_img = Image.frombytes(
                        "RGB",
                        [pix.width, pix.height],
                        pix.samples,
                    )
                    pix = None

                    proc_img = _prepare_image_for_id_ocr(
                        pil_img,
                        ImageOps,
                        ImageEnhance,
                        ImageFilter,
                    )

                    try:
                        ocr_txt = _run_rapidocr(ocr_engine, proc_img)

                        if ocr_txt.strip():
                            results.append(ocr_txt)
                    finally:
                        try:
                            proc_img.close()
                        except Exception:
                            pass
                        try:
                            pil_img.close()
                        except Exception:
                            pass
                        pix = None
                        gc.collect()

            finally:
                doc.close()
                gc.collect()

        else:
            img = Image.open(uploaded_file)

            # Do not call img.load() here. draft()/thumbnail() may allow Pillow
            # to avoid expanding a huge phone photo at full resolution first.
            proc_img = _prepare_image_for_id_ocr(
                img,
                ImageOps,
                ImageEnhance,
                ImageFilter,
            )

            try:
                txt = _run_rapidocr(ocr_engine, proc_img)

                if txt.strip():
                    results.append(txt)
            finally:
                try:
                    proc_img.close()
                except Exception:
                    pass
                gc.collect()

    except Exception as exc:
        logger.exception("Error extracting text from ID: %s", exc)

    finally:
        try:
            uploaded_file.seek(0)
        except Exception:
            pass
        gc.collect()

    final_text = "\n".join(results)
    logger.info("OCR extracted %d characters", len(final_text))

    if file_hash and final_text:
        cache.set(f"grainrise:id_ocr:{file_hash}", final_text, timeout=1800)

    return final_text

def _clean_name_string(s):
    s = str(s or "").lower().replace("ñ", "n")
    s = re.sub(r"[\.,\-/\'\"\(\):;#]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def _verify_name_against_id(legal_name, uploaded_id_file):
    """
    Compare entered legal name with name read from uploaded ID using OCR.
    Returns: (validation_status, reason)
    validation_status is one of: 'MATCH', 'MISMATCH', 'UNCERTAIN'
    """
    if not uploaded_id_file:
        return "UNCERTAIN", "No government ID uploaded."

    try:
        ocr_text = _extract_text_from_id_file(uploaded_id_file)
    except Exception as exc:
        logger.exception("OCR extraction failed: %s", exc)
        return "UNCERTAIN", "Could not process document with OCR."

    ocr_clean = _clean_name_string(ocr_text)
    ocr_compact = ocr_clean.replace(" ", "")
    ocr_words = ocr_clean.split()

    alpha_chars = re.findall(r"[a-z]", ocr_clean)
    if len(alpha_chars) < 25:
        logger.info("OCR returned fewer than 25 alpha characters (%d)", len(alpha_chars))
        return "UNCERTAIN", "The ID image is too blurry, unreadable, or missing text. Please provide a clear, well-lit photo of your government-issued ID."

    has_id_context = any(k in ocr_clean for k in ID_KEYWORDS)

    name_clean = _clean_name_string(legal_name)
    name_words = [w for w in name_clean.split() if w not in {"mr", "ms", "mrs", "dr", "atty", "engr"}]
    if not name_words:
        return "MISMATCH", "Full legal name is required."

    suffixes = {"jr", "sr", "ii", "iii", "iv", "v", "junior", "senior"}
    core_words = [w for w in name_words if w not in suffixes]

    matched_words = []
    import difflib
    for w in core_words:
        if len(w) == 1:
            # Middle initial match
            matched = any(ow.startswith(w) for ow in ocr_words)
        else:
            # Full word, compact substring, fuzzy, or initial match
            matched = (
                (w in ocr_words)
                or (w in ocr_compact)
                or any(difflib.SequenceMatcher(None, w, ow).ratio() >= 0.82 for ow in ocr_words if len(ow) >= len(w) - 1)
                or any(len(ow) == 1 and w.startswith(ow) for ow in ocr_words)
            )
        if matched:
            matched_words.append(w)

    significant_words = [w for w in core_words if len(w) > 1]
    if significant_words and len(matched_words) >= len(significant_words) * 0.75:
        return "MATCH", "Name verified successfully against government ID."

    if has_id_context and len(matched_words) == 0:
        return "MISMATCH", "Valid government ID detected, but the legal name was not found on the document."

    if significant_words and len(matched_words) < len(significant_words) * 0.5:
        return "MISMATCH", "The legal name does not match the name printed on your government ID."

    return "UNCERTAIN", "Could not confidently verify that the name matches your ID. Please ensure your legal name matches the ID exactly or upload a clearer photo."

def _send_verification_email(name, email, role, raw_token):
    frontend_base = getattr(settings, "FRONTEND_URL", "http://localhost:5173")
    verify_url = f"{frontend_base.rstrip('/')}/partner-with-us/verify-email/{raw_token}"
    role_label = ROLE_LABELS.get(role, role.capitalize())

    subject = f"Verify Your GrainRise Partnership Application ({role_label})"
    text_content = f"""Hello {name},

Thank you for your interest in partnering with GrainRise as a {role_label}.

Please verify your email address by visiting this link:
{verify_url}

This link expires in 24 hours.

If you did not make this request, please disregard this email.

GrainRise Team"""
    html_content = f"""
    <!DOCTYPE html>
    <html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Verify Your Email</title>
    </head>
    <body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; color: #1e293b;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #f1f5f9; padding: 40px 16px;">
            <tr>
                <td align="center">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width: 600px; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.02); border: 1px solid #e2e8f0;">
                        <!-- Header Banner -->
                        <tr>
                            <td style="background: linear-gradient(135deg, #064e1e 0%, #0f7634 100%); padding: 36px 32px 32px 32px; text-align: center;">
                                <div style="display: inline-block; background-color: rgba(255, 255, 255, 0.15); padding: 8px 16px; border-radius: 30px; margin-bottom: 12px; border: 1px solid rgba(255, 255, 255, 0.25);">
                                    <span style="font-size: 11px; font-weight: 700; color: #fef08a; text-transform: uppercase; letter-spacing: 1.5px;">Email Verification</span>
                                </div>
                                <h1 style="margin: 0; font-size: 26px; font-weight: 800; color: #ffffff; letter-spacing: -0.5px;">GrainRise</h1>
                                <p style="margin: 6px 0 0 0; font-size: 13px; color: #bbf7d0; font-weight: 500;">Agricultural Supply & Distribution Platform</p>
                            </td>
                        </tr>

                        <!-- Body Content -->
                        <tr>
                            <td style="padding: 36px 32px 28px 32px;">
                                <h2 style="margin: 0 0 16px 0; font-size: 20px; font-weight: 700; color: #0f172a; line-height: 1.3;">
                                    Hello, {escape(name)}!
                                </h2>
                                <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #475569;">
                                    Thank you for submitting your partnership application as a <strong style="color: #065f46; font-weight: 700;">{escape(role_label)}</strong>.
                                </p>
                                <p style="margin: 0 0 28px 0; font-size: 14px; line-height: 1.6; color: #475569;">
                                    To ensure the security of your inquiry and submit your application for administrative review, please verify your email address by clicking the button below:
                                </p>

                                <!-- CTA Button -->
                                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin: 20px 0 24px 0;">
                                    <tr>
                                        <td align="center">
                                            <a href="{verify_url}" target="_blank" style="display: inline-block; background: linear-gradient(135deg, #08511f 0%, #0d6e2c 100%); color: #ffffff; text-decoration: none; padding: 14px 38px; border-radius: 10px; font-size: 15px; font-weight: 700; letter-spacing: 0.2px; box-shadow: 0 4px 12px rgba(8, 81, 31, 0.35); text-align: center;">
                                                Verify Email Address &rarr;
                                            </a>
                                        </td>
                                    </tr>
                                </table>

                                <!-- Expiry Notice -->
                                <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; margin: 24px 0; text-align: center;">
                                    <span style="font-size: 12px; color: #64748b; font-weight: 500;">
                                        &#9200; This verification link is valid for <strong>24 hours</strong>.
                                    </span>
                                </div>

                                <p style="margin: 20px 0 0 0; font-size: 12px; color: #94a3b8; text-align: center; line-height: 1.5;">
                                    Or copy and paste this link into your browser:<br>
                                    <a href="{verify_url}" style="color: #08511f; word-break: break-all; text-decoration: underline;">{verify_url}</a>
                                </p>
                            </td>
                        </tr>

                        <!-- Footer -->
                        <tr>
                            <td style="background-color: #f8fafc; padding: 24px 32px; border-top: 1px solid #e2e8f0; text-align: center;">
                                <p style="margin: 0; font-size: 11px; color: #94a3b8; line-height: 1.5;">
                                    If you did not initiate this request, you can safely ignore this email.<br>
                                    &copy; 2026 GrainRise Platform. All rights reserved.
                                </p>
                            </td>
                        </tr>
                    </table>
                </td>
            </tr>
        </table>
    </body>
    </html>
    """
    from api.services.email_sender import send_grainrise_email

    sent, err_msg = send_grainrise_email(
        subject=subject,
        text_content=text_content,
        html_content=html_content,
        recipient_email=email,
    )
    if not sent:
        raise RuntimeError(err_msg or "Failed to send verification email.")
    return True

def _send_sms_via_textbee(recipient_phone, message_text):
    """
    Sends an SMS using Textbee API gateway.
    POST https://api.textbee.dev/api/v1/gateway/send-sms
    Uses x-api-key, recipients, message, deviceId, and configured simSubscriptionId.
    Normalizes Philippine phone numbers to +63 format.
    OTP codes and API credentials are kept strictly out of logs.
    """
    api_key = (os.getenv("TEXTBEE_API_KEY") or "").strip()
    device_id = (os.getenv("TEXTBEE_DEVICE_ID") or "").strip()
    base_url = (os.getenv("TEXTBEE_BASE_URL") or "https://api.textbee.dev/api/v1").strip()
    sim_sub_id = os.getenv("TEXTBEE_SIM_SUBSCRIPTION_ID")

    if not api_key:
        logger.error("TEXTBEE_API_KEY is not configured in backend environment.")
        raise RuntimeError("SMS gateway configuration error: API key missing.")

    url = f"{base_url.rstrip('/')}/gateway/send-sms"
    payload = {
        "recipients": [recipient_phone],
        "message": message_text,
    }
    if device_id:
        payload["deviceId"] = device_id
    if sim_sub_id is not None and str(sim_sub_id).strip() != "":
        try:
            payload["simSubscriptionId"] = int(sim_sub_id)
        except (ValueError, TypeError):
            pass

    headers = {
        "x-api-key": api_key,
        "Content-Type": "application/json",
        "User-Agent": "GrainRise-Backend/1.0 (Windows NT 10.0; Win64; x64)",
    }

    data_bytes = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data_bytes, headers=headers, method="POST")

    try:
        with urllib.request.urlopen(req, timeout=20) as response:
            status_code = response.status
            if status_code not in (200, 201):
                logger.error("Textbee API returned status %s", status_code)
                raise RuntimeError(f"Textbee API returned status {status_code}")

            masked_phone = recipient_phone[:5] + "***" + recipient_phone[-2:] if len(recipient_phone) >= 7 else "***"
            logger.info("Textbee SMS successfully accepted for recipient %s", masked_phone)
            return True
    except urllib.error.HTTPError as exc:
        logger.error("Textbee HTTPError: status %s", exc.code)
        raise RuntimeError(f"SMS delivery failed (HTTP {exc.code})") from exc
    except Exception as exc:
        logger.error("Textbee connection error: %s", exc)
        raise RuntimeError(f"SMS gateway connection error: {exc}") from exc


def _generate_sms_otp():
    """Generates a secure 6-digit numeric OTP and its SHA-256 hash."""
    otp_code = str(secrets.randbelow(900000) + 100000)
    otp_hash = hashlib.sha256(otp_code.encode("utf-8")).hexdigest()
    return otp_code, otp_hash



def _check_email_used(email):
    norm_email = (email or "").strip().lower()
    if not norm_email:
        return False, None
    with connection.cursor() as cursor:
        cursor.execute("SELECT user_id FROM users WHERE LOWER(email) = %s LIMIT 1", [norm_email])
        if cursor.fetchone():
            return True, "This email address is already registered to an existing account."
        cursor.execute(
            "SELECT partnership_inquiry_id FROM partnership_inquiries WHERE LOWER(email) = %s AND status IN ('to_review', 'active') LIMIT 1",
            [norm_email]
        )
        if cursor.fetchone():
            return True, "This email address has already been used in an existing partnership application."
    return False, None


def _check_organization_used(organization):
    norm_org = (organization or "").strip().lower()
    if not norm_org:
        return False, None
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT supplier_profile_id FROM supplier_profiles WHERE LOWER(business_name) = %s OR LOWER(organization_name) = %s LIMIT 1",
            [norm_org, norm_org]
        )
        if cursor.fetchone():
            return True, "This company or organization name is already registered."
        cursor.execute(
            "SELECT warehouse_profile_id FROM warehouse_profiles WHERE LOWER(business_name) = %s OR LOWER(organization_name) = %s LIMIT 1",
            [norm_org, norm_org]
        )
        if cursor.fetchone():
            return True, "This company or organization name is already registered."
        cursor.execute(
            "SELECT partnership_inquiry_id FROM partnership_inquiries WHERE LOWER(organization_company) = %s AND status IN ('to_review', 'active') LIMIT 1",
            [norm_org]
        )
        if cursor.fetchone():
            return True, "This company or organization name is already used in an active partnership application."
    return False, None


def _check_name_used(name):
    norm_name = " ".join((name or "").strip().lower().split())
    if not norm_name:
        return False, None
    with connection.cursor() as cursor:
        cursor.execute("""
            SELECT user_id FROM users 
            WHERE LOWER(TRIM(CONCAT(COALESCE(first_name, ''), ' ', COALESCE(last_name, '')))) = %s
               OR LOWER(TRIM(first_name)) = %s
            LIMIT 1
        """, [norm_name, norm_name])
        if cursor.fetchone():
            return True, "This full name has already been registered to an existing account."
        cursor.execute(
            "SELECT partnership_inquiry_id FROM partnership_inquiries WHERE LOWER(TRIM(name)) = %s AND status IN ('to_review', 'active') LIMIT 1",
            [norm_name]
        )
        if cursor.fetchone():
            return True, "This name is already used in an existing partnership application."
    return False, None


@api_view(["GET"])
@permission_classes([AllowAny])
def check_partnership_availability(request):
    """
    GET /api/partnership-inquiries/check-availability/
    Query params: ?email=...&name=...&organization=...
    """
    email = request.query_params.get("email")
    name = request.query_params.get("name")
    organization = request.query_params.get("organization") or request.query_params.get("organization_company")

    res = {
        "email_used": False,
        "email_error": None,
        "organization_used": False,
        "organization_error": None,
        "name_used": False,
        "name_error": None,
    }

    if email:
        used, err = _check_email_used(email)
        res["email_used"] = used
        res["email_error"] = err

    if organization:
        used, err = _check_organization_used(organization)
        res["organization_used"] = used
        res["organization_error"] = err

    if name:
        used, err = _check_name_used(name)
        res["name_used"] = used
        res["name_error"] = err

    return Response(res, status=http_status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([AllowAny])
@parser_classes([MultiPartParser, FormParser])
def verify_partnership_id(request):
    """
    POST /api/partnership-inquiries/verify-id/
    Lightweight endpoint verifying Legal Name against uploaded Government ID.
    Reuses cached OCR text if the file was previously processed.
    """
    name = (request.data.get("name") or "").strip()
    uploaded_gov_id = request.FILES.get("government_issued_id")

    if not name:
        return Response(
            {
                "success": False,
                "status": "MISMATCH",
                "detail": "Full legal name is required before verifying your ID.",
            },
            status=http_status.HTTP_400_BAD_REQUEST,
        )

    if not uploaded_gov_id:
        return Response(
            {
                "success": False,
                "status": "UNCERTAIN",
                "detail": "A government-issued ID file is required for verification.",
            },
            status=http_status.HTTP_400_BAD_REQUEST,
        )

    if uploaded_gov_id.size > MAX_FILE_BYTES:
        return Response(
            {
                "success": False,
                "status": "UNCERTAIN",
                "detail": "Government ID file exceeds the 5 MB limit.",
            },
            status=http_status.HTTP_400_BAD_REQUEST,
        )

    _, ext = os.path.splitext((uploaded_gov_id.name or "").lower())
    if ext not in ALLOWED_EXTENSIONS:
        return Response(
            {
                "success": False,
                "status": "UNCERTAIN",
                "detail": f"File type '{ext}' is not supported. Allowed: JPG, PNG, WEBP, PDF.",
            },
            status=http_status.HTTP_400_BAD_REQUEST,
        )

    validation_status, reason = _verify_name_against_id(name, uploaded_gov_id)
    logger.info("Standalone ID verification: status=%s, reason=%s", validation_status, reason)

    if validation_status == "MATCH":
        return Response(
            {
                "success": True,
                "status": "MATCH",
                "message": reason or "Government ID verified successfully. Your name matches the submitted ID.",
            },
            status=http_status.HTTP_200_OK,
        )
    elif validation_status == "MISMATCH":
        return Response(
            {
                "success": False,
                "status": "MISMATCH",
                "error_code": "NAME_MISMATCH",
                "title": "Name Does Not Match ID",
                "detail": reason or "The legal name entered does not match the name printed on the government-issued ID.",
            },
            status=http_status.HTTP_422_UNPROCESSABLE_ENTITY,
        )
    else:
        return Response(
            {
                "success": False,
                "status": "UNCERTAIN",
                "error_code": "ID_VERIFICATION_UNCERTAIN",
                "title": "ID Verification Inconclusive",
                "detail": reason or "Could not clearly read your name from the submitted ID. Please upload a clearer photo.",
            },
            status=http_status.HTTP_422_UNPROCESSABLE_ENTITY,
        )


@api_view(["POST"])
@permission_classes([AllowAny])
@parser_classes([MultiPartParser, FormParser])
def submit_partnership_inquiry(request):
    """
    POST /api/partnership-inquiries/
    Submits application with duplicate validation, multi-file document upload support,
    and selectable verification method for Farmers (SMS OTP or Email Verification).
    """
    data = request.data
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    organization_company = (data.get("organization") or data.get("organization_company") or "").strip()
    partner_role = (data.get("partner_role") or data.get("role") or "").strip().lower()
    verification_method = (data.get("verification_method") or "").strip().lower()
    raw_phone = data.get("contact_number") or data.get("contact")
    raw_message = data.get("message")

    # Only Farmer can select SMS OTP; Miller, Warehouse, Retailer always use Email Verification
    if not partner_role or partner_role not in ALLOWED_PARTNER_ROLES:
        partner_role = "retailer"

    if partner_role != "farmer":
        verification_method = "email"
    else:
        if verification_method not in ("sms", "email"):
            verification_method = "sms"

    # Two required single-file uploads: government_issued_id and business_verification_document
    uploaded_gov_id = request.FILES.get("government_issued_id")
    uploaded_biz_doc = request.FILES.get("business_verification_document")
    if not uploaded_biz_doc:
        uploaded_biz_doc = request.FILES.get("business_verification_documents")

    errors = {}
    if not name:
        errors["name"] = "Full legal name is required."
    else:
        name_used, name_err = _check_name_used(name)
        if name_used:
            errors["name"] = name_err

    # Email requirement depends on role and verification method
    if partner_role == "farmer" and verification_method == "sms":
        # Email is optional when SMS OTP is chosen for Farmer
        if email:
            if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
                errors["email"] = "Please enter a valid email address."
            else:
                email_used, email_err = _check_email_used(email)
                if email_used:
                    errors["email"] = email_err
    else:
        # Email is required for Email Verification (all non-farmers, or farmer choosing email)
        if not email:
            errors["email"] = "Email is required."
        elif not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
            errors["email"] = "Please enter a valid email address."
        else:
            email_used, email_err = _check_email_used(email)
            if email_used:
                errors["email"] = email_err

    # Organization / Company
    if not organization_company:
        if partner_role == "farmer":
            organization_company = "Independent Farmer"
        else:
            errors["organization"] = "Organization or company name is required."
    else:
        org_used, org_err = _check_organization_used(organization_company)
        if org_used:
            errors["organization"] = org_err

    normalized_phone = _validate_and_normalize_phone(raw_phone)
    if not normalized_phone:
        errors["contact_number"] = "Please enter a valid Philippine contact number (e.g., 09XXXXXXXXX or +639XXXXXXXXX)."

    clean_msg = _sanitize_message(raw_message)
    if not clean_msg:
        errors["message"] = "Partnership message is required."

    if not uploaded_gov_id:
        errors["government_issued_id"] = "A valid government-issued ID is required."
    elif uploaded_gov_id.size > MAX_FILE_BYTES:
        errors["government_issued_id"] = f"File '{uploaded_gov_id.name}' exceeds the 5MB size limit."
    else:
        _, ext = os.path.splitext((uploaded_gov_id.name or "").lower())
        if ext not in ALLOWED_EXTENSIONS:
            errors["government_issued_id"] = f"File '{uploaded_gov_id.name}' has an unsupported file type '{ext}'. Allowed: JPG, PNG, WEBP, PDF."

    if not uploaded_biz_doc:
        errors["business_verification_document"] = "A valid business verification document is required."
    elif uploaded_biz_doc.size > MAX_FILE_BYTES:
        errors["business_verification_document"] = f"File '{uploaded_biz_doc.name}' exceeds the 5MB size limit."
    else:
        _, ext = os.path.splitext((uploaded_biz_doc.name or "").lower())
        if ext not in ALLOWED_EXTENSIONS:
            errors["business_verification_document"] = f"File '{uploaded_biz_doc.name}' has an unsupported file type '{ext}'. Allowed: JPG, PNG, WEBP, PDF."

    if errors:
        return Response(errors, status=http_status.HTTP_400_BAD_REQUEST)

    # Validate Legal Name vs Government-Issued ID via OCR
    validation_status, reason = _verify_name_against_id(name, uploaded_gov_id)
    logger.info("Partnership Inquiry name-vs-ID verification: status=%s, reason=%s", validation_status, reason)

    if validation_status == "MISMATCH":
        return Response(
            {
                "success": False,
                "validation_status": "MISMATCH",
                "error_code": "NAME_MISMATCH",
                "title": "Name Does Not Match ID",
                "detail": reason or "The full legal name you entered does not match the name detected on your uploaded government-issued ID. Please enter your name exactly as shown on your ID or upload the correct document.",
            },
            status=http_status.HTTP_422_UNPROCESSABLE_ENTITY,
        )

    if validation_status != "MATCH":
        return Response(
            {
                "success": False,
                "validation_status": "UNCERTAIN",
                "error_code": "ID_VERIFICATION_FAILED",
                "title": "ID Verification Inconclusive",
                "detail": reason or "Unable to clearly read your name from the submitted ID. Please ensure the image is clear, readable, and not blurry, or upload a different government ID.",
            },
            status=http_status.HTTP_422_UNPROCESSABLE_ENTITY,
        )

    # Save documents only if uploaded
    import uuid
    app_uuid = uuid.uuid4()
    gov_id_path = None
    biz_doc_path = None
    try:
        if uploaded_gov_id:
            gov_id_path = _validate_and_save_document(uploaded_gov_id, app_uuid, prefix="gov_id")
        if uploaded_biz_doc:
            biz_doc_path = _validate_and_save_document(uploaded_biz_doc, app_uuid, prefix="biz_doc")
    except Exception as exc:
        logger.exception("Failed to save documents: %s", exc)
        return Response({"detail": "Failed to store uploaded document."}, status=http_status.HTTP_500_INTERNAL_SERVER_ERROR)

    # Handle Verification according to selected method
    if verification_method == "sms":
        raw_token, token_hash = _generate_verification_token()
        expires_at = timezone.now() + timedelta(seconds=VERIFICATION_TOKEN_TTL_SECONDS)

        # SAVE Farmer's inquiry BEFORE requesting the SMS
        try:
            inquiry = PartnershipInquiry.objects.create(
                partnership_inquiry_id=app_uuid,
                name=name,
                email=email if email else None,
                organization_company=organization_company if organization_company else "Independent Farmer",
                partner_role=partner_role,
                contact_number=normalized_phone,
                message=clean_msg,
                government_issued_id=gov_id_path,
                business_verification_document=biz_doc_path,
                status=PartnershipInquiry.Status.TO_REVIEW,
                email_verified=False,
                contact_number_verified=False,
                verification_token_hash=token_hash,
                verification_expires_at=expires_at,
                resend_count=0,
            )
        except Exception as exc:
            logger.exception("Error creating partnership inquiry with SMS verification link: %s", exc)
            return Response(
                {"success": False, "detail": "Unable to save partnership application."},
                status=http_status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        frontend_base = getattr(settings, "FRONTEND_URL", "http://localhost:5173")
        verify_url = f"{frontend_base.rstrip('/')}/partner-with-us/verify-sms/{raw_token}"
        sms_message = (
            f"Verify your GrainRise Farmer application by clicking this link: {verify_url}\n"
            f"Link valid for 24 hours. Do not share this link."
        )

        try:
            _send_sms_via_textbee(normalized_phone, sms_message)
        except Exception as exc:
            logger.warning("Could not send verification SMS: %s", exc)
            return Response(
                {
                    "success": False,
                    "validation_status": "MATCH",
                    "verification_method": "sms",
                    "sms_sent": False,
                    "inquiry_id": str(app_uuid),
                    "contact_number": normalized_phone,
                    "detail": (
                        "Your partnership inquiry was recorded, but the verification SMS could not be "
                        "delivered immediately. SMS delivery may be delayed depending on mobile signal. "
                        "You may click Resend Verification Link or choose Email Verification instead."
                    ),
                },
                status=http_status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        return Response(
            {
                "success": True,
                "validation_status": "MATCH",
                "verification_method": "sms",
                "sms_sent": True,
                "inquiry_id": str(app_uuid),
                "contact_number": normalized_phone,
                "message": "Your partnership inquiry has been received. A verification link has been sent to your mobile phone.",
            },
            status=http_status.HTTP_201_CREATED,
        )

    else:
        # Email Verification Flow (Standard for Miller, Warehouse, Retailer, and Farmer who chose Email)
        raw_token, token_hash = _generate_verification_token()
        expires_at = timezone.now() + timedelta(seconds=VERIFICATION_TOKEN_TTL_SECONDS)

        try:
            inquiry = PartnershipInquiry.objects.create(
                partnership_inquiry_id=app_uuid,
                name=name,
                email=email,
                organization_company=organization_company,
                partner_role=partner_role,
                contact_number=normalized_phone,
                message=clean_msg,
                government_issued_id=gov_id_path,
                business_verification_document=biz_doc_path,
                status=PartnershipInquiry.Status.TO_REVIEW,
                email_verified=False,
                contact_number_verified=False,
                verification_token_hash=token_hash,
                verification_expires_at=expires_at,
                resend_count=0,
            )
        except Exception as exc:
            logger.exception("Error creating partnership inquiry: %s", exc)
            return Response(
                {"success": False, "detail": "Unable to save partnership application."},
                status=http_status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        try:
            _send_verification_email(name, email, partner_role, raw_token)
        except Exception as exc:
            logger.warning("Could not send verification email: %s", exc)
            return Response(
                {
                    "success": False,
                    "validation_status": "MATCH",
                    "requires_email_verification": True,
                    "verification_method": "email",
                    "email_sent": False,
                    "inquiry_id": str(app_uuid),
                    "email": email,
                    "detail": (
                        "Your partnership application was saved, but the verification "
                        "email could not be delivered immediately. Please click Resend Verification below."
                    ),
                },
                status=http_status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        return Response(
            {
                "success": True,
                "validation_status": "MATCH",
                "verification_method": "email",
                "message": "Your partnership application has been received. Please verify your email address.",
                "requires_email_verification": True,
                "email_sent": True,
                "inquiry_id": str(app_uuid),
                "email": email,
            },
            status=http_status.HTTP_201_CREATED,
        )


@api_view(["GET"])
@permission_classes([AllowAny])
def verify_partnership_email(request, token):
    """
    GET /api/partnership-inquiries/verify-email/<token>/
    Verifies partnership inquiry email.
    METHOD ISOLATION: Updates email_verified ONLY. Never modifies contact_number_verified.
    Inquiry remains in to_review status awaiting Admin approval.
    """
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()

    try:
        inquiry = PartnershipInquiry.objects.filter(
            verification_token_hash=token_hash
        ).first()

        if inquiry is None:
            return Response(
                {
                    "success": False,
                    "error_code": "INVALID_VERIFICATION_TOKEN",
                    "detail": (
                        "This verification link is invalid or has already "
                        "been replaced by a newer verification link."
                    ),
                },
                status=http_status.HTTP_400_BAD_REQUEST,
            )

        if inquiry.email_verified:
            return Response(
                {
                    "success": True,
                    "already_verified": True,
                    "verification_type": "email",
                    "message": "This partnership inquiry email has already been verified.",
                },
                status=http_status.HTTP_200_OK,
            )

        if (
            inquiry.verification_expires_at
            and timezone.now() > inquiry.verification_expires_at
        ):
            return Response(
                {
                    "success": False,
                    "error_code": "VERIFICATION_LINK_EXPIRED",
                    "inquiry_id": str(inquiry.partnership_inquiry_id),
                    "email": inquiry.email,
                    "detail": (
                        "This verification link has expired. "
                        "Please request a new verification email."
                    ),
                },
                status=http_status.HTTP_410_GONE,
            )

        # METHOD ISOLATION: Update email_verified ONLY
        inquiry.email_verified = True
        inquiry.verified_at = timezone.now()
        inquiry.save(
            update_fields=[
                "email_verified",
                "verified_at",
                "updated_at",
            ]
        )

        logger.info("Partnership inquiry %s email verified", inquiry.partnership_inquiry_id)

        return Response(
            {
                "success": True,
                "already_verified": False,
                "verification_type": "email",
                "message": (
                    "Email verified successfully! "
                    "Your application is now in review."
                ),
            },
            status=http_status.HTTP_200_OK,
        )

    except Exception as exc:
        logger.exception("Verification error: %s", exc)
        return Response(
            {
                "success": False,
                "detail": "Unable to verify this email address at this time.",
            },
            status=http_status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


@api_view(["POST"])
@permission_classes([AllowAny])
def verify_partnership_sms_link(request, token=None):
    """
    POST /api/partnership-inquiries/verify-sms/<str:token>/
    or POST /api/partnership-inquiries/verify-sms/ with body {"token": "..."}
    Requires explicit user action (button click) via POST.
    METHOD ISOLATION: Updates contact_number_verified ONLY. Never modifies email_verified.
    Inquiry remains in to_review status awaiting Admin approval.
    Works across devices and browsers; one-time verification valid for 24 hours.
    """
    raw_token = (token or request.data.get("token") or "").strip()
    if not raw_token:
        return Response(
            {"success": False, "detail": "Verification token is required."},
            status=http_status.HTTP_400_BAD_REQUEST,
        )

    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()

    try:
        inquiry = PartnershipInquiry.objects.filter(
            verification_token_hash=token_hash
        ).first()

        if inquiry is None:
            return Response(
                {
                    "success": False,
                    "error_code": "INVALID_VERIFICATION_TOKEN",
                    "detail": (
                        "This verification link is invalid or has already "
                        "been replaced by a newer verification link."
                    ),
                },
                status=http_status.HTTP_400_BAD_REQUEST,
            )

        if inquiry.contact_number_verified:
            return Response(
                {
                    "success": True,
                    "already_verified": True,
                    "verification_type": "sms",
                    "message": "This mobile number has already been verified.",
                },
                status=http_status.HTTP_200_OK,
            )

        if (
            inquiry.verification_expires_at
            and timezone.now() > inquiry.verification_expires_at
        ):
            return Response(
                {
                    "success": False,
                    "error_code": "VERIFICATION_LINK_EXPIRED",
                    "inquiry_id": str(inquiry.partnership_inquiry_id),
                    "detail": (
                        "This verification link has expired. "
                        "Please request a new verification link."
                    ),
                },
                status=http_status.HTTP_410_GONE,
            )

        # METHOD ISOLATION: Update contact_number_verified ONLY
        inquiry.contact_number_verified = True
        inquiry.verified_at = timezone.now()
        inquiry.save(
            update_fields=[
                "contact_number_verified",
                "verified_at",
                "updated_at",
            ]
        )

        logger.info("Partnership inquiry %s verified via explicit SMS link POST confirmation", inquiry.partnership_inquiry_id)

        return Response(
            {
                "success": True,
                "already_verified": False,
                "verification_type": "sms",
                "message": "Mobile number verified successfully! Your application is now in review.",
            },
            status=http_status.HTTP_200_OK,
        )

    except Exception as exc:
        logger.exception("SMS link verification error: %s", exc)
        return Response(
            {
                "success": False,
                "detail": "Unable to verify this mobile number at this time.",
            },
            status=http_status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


@api_view(["POST"])
@permission_classes([AllowAny])
def verify_partnership_otp(request):
    """
    POST /api/partnership-inquiries/verify-otp/
    Body: {"inquiry_id": "...", "otp": "..."}
    Verifies SMS OTP code against stored SHA-256 hash.
    Preserves inquiry status as to_review (Admin approval still required).
    Never marks verified on acceptance of SMS request; only on valid user-entered code.
    """
    inquiry_id = str(request.data.get("inquiry_id") or "").strip()
    raw_otp = str(request.data.get("otp") or "").strip()

    if not inquiry_id:
        return Response(
            {"success": False, "detail": "Inquiry ID is required."},
            status=http_status.HTTP_400_BAD_REQUEST,
        )

    if not raw_otp or not re.match(r"^\d{6}$", raw_otp):
        return Response(
            {
                "success": False,
                "error_code": "INVALID_OTP",
                "detail": "Please enter a valid 6-digit verification code.",
            },
            status=http_status.HTTP_400_BAD_REQUEST,
        )

    try:
        inquiry = PartnershipInquiry.objects.filter(
            partnership_inquiry_id=inquiry_id
        ).first()

        if inquiry is None:
            return Response(
                {
                    "success": False,
                    "error_code": "INQUIRY_NOT_FOUND",
                    "detail": "Partnership inquiry was not found.",
                },
                status=http_status.HTTP_404_NOT_FOUND,
            )

        if inquiry.contact_number_verified or inquiry.email_verified:
            return Response(
                {
                    "success": True,
                    "already_verified": True,
                    "message": "This partnership inquiry has already been verified.",
                },
                status=http_status.HTTP_200_OK,
            )

        if inquiry.verification_expires_at and timezone.now() > inquiry.verification_expires_at:
            return Response(
                {
                    "success": False,
                    "error_code": "OTP_EXPIRED",
                    "inquiry_id": str(inquiry.partnership_inquiry_id),
                    "detail": "This verification code has expired. Please request a new code.",
                },
                status=http_status.HTTP_410_GONE,
            )

        input_hash = hashlib.sha256(raw_otp.encode("utf-8")).hexdigest()
        if not inquiry.verification_token_hash or not hmac.compare_digest(input_hash, inquiry.verification_token_hash):
            return Response(
                {
                    "success": False,
                    "error_code": "INVALID_OTP",
                    "detail": "Incorrect verification code. Please check your SMS and try again.",
                },
                status=http_status.HTTP_400_BAD_REQUEST,
            )

        # Successfully verified! Set contact_number_verified and verified_at.
        # Preserve status as TO_REVIEW for Admin approval!
        inquiry.contact_number_verified = True
        inquiry.verified_at = timezone.now()
        inquiry.save(
            update_fields=[
                "contact_number_verified",
                "verified_at",
                "updated_at",
            ]
        )

        logger.info("Partnership inquiry %s verified via SMS OTP", inquiry.partnership_inquiry_id)

        return Response(
            {
                "success": True,
                "already_verified": False,
                "message": "Mobile number verified successfully! Your application is now in review.",
            },
            status=http_status.HTTP_200_OK,
        )

    except Exception as exc:
        logger.exception("OTP verification error: %s", exc)
        return Response(
            {"success": False, "detail": "Unable to verify code at this time."},
            status=http_status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


@api_view(["POST"])
@permission_classes([AllowAny])
def resend_partnership_verification(request):
    """
    POST /api/partnership-inquiries/resend-verification/
    Body: {"inquiry_id": "...", "method": "sms" | "email", "email": "..."}
    Handles resending verification code/link with cooldown and rate limit restrictions.
    """
    data = request.data
    inquiry_id = str(data.get("inquiry_id") or "").strip()
    email = (data.get("email") or "").strip().lower()
    method = (data.get("method") or "").strip().lower()

    inquiry = None
    if inquiry_id:
        inquiry = PartnershipInquiry.objects.filter(
            partnership_inquiry_id=inquiry_id
        ).first()

    if inquiry is None and email:
        inquiry = PartnershipInquiry.objects.filter(
            email=email
        ).order_by("-created_at").first()

    if inquiry is None:
        return Response(
            {
                "success": False,
                "detail": "Partnership application could not be found.",
            },
            status=http_status.HTTP_404_NOT_FOUND,
        )

    if inquiry.contact_number_verified or inquiry.email_verified:
        return Response(
            {
                "success": False,
                "detail": "This partnership inquiry has already been verified.",
            },
            status=http_status.HTTP_400_BAD_REQUEST,
        )

    # Cooldown check (60 seconds)
    if inquiry.last_resend_at:
        elapsed = (timezone.now() - inquiry.last_resend_at).total_seconds()
        if elapsed < RESEND_COOLDOWN_SECONDS:
            retry_after = int(RESEND_COOLDOWN_SECONDS - elapsed)
            return Response(
                {
                    "success": False,
                    "error_code": "RATE_LIMITED",
                    "retry_after": retry_after,
                    "detail": f"Please wait {retry_after} seconds before requesting another code.",
                },
                status=http_status.HTTP_429_TOO_MANY_REQUESTS,
            )

    # Max resend attempts check (5 attempts)
    if (inquiry.resend_count or 0) >= MAX_SMS_RESEND_COUNT:
        return Response(
            {
                "success": False,
                "error_code": "MAX_RESENDS_EXCEEDED",
                "detail": "Maximum resend attempts reached. Please contact support or try again later.",
            },
            status=http_status.HTTP_429_TOO_MANY_REQUESTS,
        )

    # Determine method
    if not method:
        if inquiry.partner_role == "farmer" and not inquiry.email and inquiry.contact_number:
            method = "sms"
        else:
            method = "email"

    if method == "sms":
        if inquiry.partner_role != "farmer":
            return Response(
                {"success": False, "detail": "SMS verification is only available for Farmer inquiries."},
                status=http_status.HTTP_400_BAD_REQUEST,
            )

        raw_token, token_hash = _generate_verification_token()
        inquiry.verification_token_hash = token_hash
        inquiry.verification_expires_at = timezone.now() + timedelta(seconds=VERIFICATION_TOKEN_TTL_SECONDS)
        inquiry.resend_count = (inquiry.resend_count or 0) + 1
        inquiry.last_resend_at = timezone.now()
        inquiry.save(
            update_fields=[
                "verification_token_hash",
                "verification_expires_at",
                "resend_count",
                "last_resend_at",
                "updated_at",
            ]
        )

        frontend_base = getattr(settings, "FRONTEND_URL", "http://localhost:5173")
        verify_url = f"{frontend_base.rstrip('/')}/partner-with-us/verify-sms/{raw_token}"
        sms_message = (
            f"Verify your GrainRise Farmer application by clicking this link: {verify_url}\n"
            f"Link valid for 24 hours. Do not share this link."
        )
        try:
            _send_sms_via_textbee(inquiry.contact_number, sms_message)
        except Exception as exc:
            logger.exception("Could not resend SMS link for inquiry %s: %s", inquiry.partnership_inquiry_id, exc)
            return Response(
                {
                    "success": False,
                    "inquiry_id": str(inquiry.partnership_inquiry_id),
                    "verification_method": "sms",
                    "detail": (
                        "Verification SMS could not be sent immediately. SMS delivery may be delayed depending on mobile signal. "
                        "You may try again in a moment, or switch to Email Verification."
                    ),
                },
                status=http_status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        return Response(
            {
                "success": True,
                "inquiry_id": str(inquiry.partnership_inquiry_id),
                "verification_method": "sms",
                "message": "A new verification link has been sent via SMS.",
            },
            status=http_status.HTTP_200_OK,
        )

    else:
        # Email Verification
        target_email = email or inquiry.email
        if not target_email:
            return Response(
                {"success": False, "detail": "Email address is required for email verification."},
                status=http_status.HTTP_400_BAD_REQUEST,
            )

        if not inquiry.email and target_email:
            inquiry.email = target_email

        raw_token, token_hash = _generate_verification_token()
        inquiry.verification_token_hash = token_hash
        inquiry.verification_expires_at = timezone.now() + timedelta(seconds=VERIFICATION_TOKEN_TTL_SECONDS)
        inquiry.resend_count = (inquiry.resend_count or 0) + 1
        inquiry.last_resend_at = timezone.now()
        inquiry.save(
            update_fields=[
                "email",
                "verification_token_hash",
                "verification_expires_at",
                "resend_count",
                "last_resend_at",
                "updated_at",
            ]
        )

        try:
            _send_verification_email(
                inquiry.name,
                inquiry.email,
                inquiry.partner_role,
                raw_token,
            )
        except Exception as exc:
            logger.exception(
                "Could not resend partnership verification email for inquiry %s: %s",
                inquiry.partnership_inquiry_id,
                exc,
            )
            return Response(
                {
                    "success": False,
                    "inquiry_id": str(inquiry.partnership_inquiry_id),
                    "email": inquiry.email,
                    "verification_method": "email",
                    "detail": "Verification email could not be sent. Please try again in a moment.",
                },
                status=http_status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        return Response(
            {
                "success": True,
                "inquiry_id": str(inquiry.partnership_inquiry_id),
                "email": inquiry.email,
                "verification_method": "email",
                "message": "A new verification email has been sent.",
            },
            status=http_status.HTTP_200_OK,
        )


# Stubs for backwards compatibility if called
@api_view(["GET"])
def admin_list_partnership_inquiries(request):
    return Response({"success": True, "results": [], "counts": {"to_review": 0, "active": 0, "inactive": 0}})

@api_view(["GET", "PATCH", "DELETE"])
def admin_get_or_update_partnership_inquiry(request, inquiry_id):
    return Response({"success": True})

@api_view(["POST"])
def admin_update_partnership_inquiry_status(request, inquiry_id):
    return Response({"success": True})

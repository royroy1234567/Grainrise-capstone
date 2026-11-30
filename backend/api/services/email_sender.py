import base64
import hashlib
import json
import logging
import os
import smtplib
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from email.utils import formataddr, parseaddr

from django.conf import settings
from django.core.mail import EmailMultiAlternatives

logger = logging.getLogger(__name__)

# Thread-safe in-memory OAuth access token cache (avoids per-recipient token calls in bulk sends)
_TOKEN_CACHE_LOCK = threading.Lock()
_TOKEN_CACHE: dict[str, tuple[str, float]] = {}


def clear_oauth_token_cache() -> None:
    """Clear cached Gmail OAuth access tokens (used on 401 or in tests)."""
    with _TOKEN_CACHE_LOCK:
        _TOKEN_CACHE.clear()


def _is_render_or_smtp_disabled() -> bool:
    if (os.getenv("EMAIL_DISABLE_SMTP_FALLBACK") or "").strip().lower() in {"1", "true", "yes", "on"}:
        return True
    if (os.getenv("RENDER") or "").strip().lower() == "true":
        return True
    if (os.getenv("RENDER_SERVICE_ID") or "").strip():
        return True
    return False


def _sanitize_header_text(value: str | None) -> str:
    """Strip CR/LF characters to prevent malformed MIME headers (Gmail HTTP 400)."""
    return " ".join(str(value or "").replace("\r", " ").replace("\n", " ").split()).strip()


def _is_valid_external_email(addr: str) -> bool:
    cleaned = (addr or "").strip().lower()
    if not cleaned or "@" not in cleaned or " " in cleaned:
        return False
    local, _, domain = cleaned.partition("@")
    if not local or not domain or "." not in domain:
        return False
    if domain.endswith(".local") or domain in {"localhost", "example.com"}:
        return False
    return True


def _resolve_sender_header(from_email: str | None) -> str:
    """
    Resolve a valid RFC 2822 From header for Gmail API delivery.
    Never lets placeholder 'no-reply@grainrise.local' override GMAIL_SENDER_EMAIL.
    """
    default_name = _sanitize_header_text(
        os.getenv("EMAIL_FROM_NAME") or getattr(settings, "EMAIL_FROM_NAME", "GrainRise") or "GrainRise"
    )

    candidates = [
        os.getenv("GMAIL_SENDER_EMAIL"),
        from_email,
        os.getenv("EMAIL_USER"),
        getattr(settings, "EMAIL_HOST_USER", ""),
        getattr(settings, "DEFAULT_FROM_EMAIL", ""),
    ]

    for candidate in candidates:
        raw = str(candidate or "").strip()
        if not raw:
            continue
        parsed_name, parsed_addr = parseaddr(raw)
        if _is_valid_external_email(parsed_addr):
            display_name = _sanitize_header_text(parsed_name) or default_name
            return formataddr((display_name, parsed_addr.strip()))

    # Last-resort check if explicit from_email was provided even without standard TLD
    if from_email:
        parsed_name, parsed_addr = parseaddr(str(from_email).strip())
        if parsed_addr and "@" in parsed_addr:
            return formataddr((_sanitize_header_text(parsed_name) or default_name, parsed_addr.strip()))

    return ""


def _get_gmail_access_token(
    *,
    client_id: str,
    client_secret: str,
    refresh_token: str,
    timeout: int = 10,
    force_refresh: bool = False,
) -> str:
    cache_key = hashlib.sha256(f"{client_id}:{refresh_token}".encode("utf-8")).hexdigest()
    now = time.monotonic()

    if not force_refresh:
        with _TOKEN_CACHE_LOCK:
            cached = _TOKEN_CACHE.get(cache_key)
            if cached and cached[1] > now:
                return cached[0]

    token_body = urllib.parse.urlencode(
        {
            "client_id": client_id,
            "client_secret": client_secret,
            "refresh_token": refresh_token,
            "grant_type": "refresh_token",
        }
    ).encode("utf-8")

    token_request = urllib.request.Request(
        "https://oauth2.googleapis.com/token",
        data=token_body,
        method="POST",
        headers={
            "Content-Type": "application/x-www-form-urlencoded",
            "Accept": "application/json",
        },
    )

    try:
        with urllib.request.urlopen(token_request, timeout=min(timeout, 10)) as response:
            token_payload = json.loads(response.read().decode("utf-8", errors="replace"))
    except urllib.error.HTTPError as exc:
        err_body = ""
        try:
            err_body = exc.read().decode("utf-8", errors="replace")
        except Exception:
            pass
        if "invalid_grant" in err_body.lower():
            raise RuntimeError(
                "Gmail OAuth invalid_grant: refresh token expired or revoked. "
                "Publish the Google Cloud OAuth Consent Screen to Production and regenerate GMAIL_API_REFRESH_TOKEN."
            ) from exc
        raise RuntimeError(f"Gmail OAuth HTTP {exc.code}: {err_body or exc.reason}") from exc

    access_token = str(token_payload.get("access_token") or "").strip()
    if not access_token:
        raise RuntimeError(f"Gmail OAuth response missing access_token: {token_payload}")

    expires_in = int(token_payload.get("expires_in") or 3600)
    ttl = max(60, expires_in - 60)
    with _TOKEN_CACHE_LOCK:
        _TOKEN_CACHE[cache_key] = (access_token, time.monotonic() + ttl)

    return access_token


def is_fatal_email_auth_error(error_message: str | None) -> bool:
    """Detect fatal provider/config errors where retrying remaining recipients will only waste time."""
    text = str(error_message or "").lower()
    return any(
        marker in text
        for marker in (
            "invalid_grant",
            "invalid_client",
            "missing environment variables",
            "sender email address is not configured",
        )
    )


def _send_via_gmail_api_once(
    *,
    access_token: str,
    raw_b64: str,
    timeout: int,
) -> tuple[int, str]:
    send_payload = json.dumps({"raw": raw_b64}).encode("utf-8")
    send_request = urllib.request.Request(
        "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
        data=send_payload,
        method="POST",
        headers={
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
    )
    with urllib.request.urlopen(send_request, timeout=timeout) as response:
        body = response.read().decode("utf-8", errors="replace")
        return response.status, body


def send_grainrise_email(
    subject: str,
    text_content: str,
    html_content: str | None,
    recipient_email: str,
    from_email: str | None = None,
    timeout: int = 12,
) -> tuple[bool, str | None]:
    """
    Unified HTTPS-first email sender for GrainRise.

    1. Primary (Render Free & Production): Gmail REST API over HTTPS (port 443)
       with in-memory OAuth access-token caching and RFC 2822 header sanitization.
    2. Fallback (Local Dev ONLY when Gmail API is not configured and not on Render):
       Standard Django SMTP backend (never attempted on Render Free where SMTP ports are blocked).
    """
    recipient = _sanitize_header_text(recipient_email).lower()
    if not recipient or "@" not in recipient or " " in recipient:
        return False, "Invalid recipient email address."

    clean_subject = _sanitize_header_text(subject) or "GrainRise Notification"
    clean_text = str(text_content if text_content is not None else "")
    clean_html = str(html_content) if html_content else ""
    sender = _resolve_sender_header(from_email)

    gmail_client_id = (os.getenv("GMAIL_API_CLIENT_ID") or "").strip()
    gmail_client_secret = (os.getenv("GMAIL_API_CLIENT_SECRET") or "").strip()
    gmail_refresh_token = (os.getenv("GMAIL_API_REFRESH_TOKEN") or "").strip()

    missing_gmail_creds = []
    if not gmail_client_id:
        missing_gmail_creds.append("GMAIL_API_CLIENT_ID")
    if not gmail_client_secret:
        missing_gmail_creds.append("GMAIL_API_CLIENT_SECRET")
    if not gmail_refresh_token:
        missing_gmail_creds.append("GMAIL_API_REFRESH_TOKEN")

    gmail_issue: str | None = None

    # ========================================================
    # 1. GMAIL REST API (HTTPS PORT 443)
    # ========================================================
    if not missing_gmail_creds:
        if not sender:
            gmail_issue = "Gmail API sender email address is not configured (set GMAIL_SENDER_EMAIL)."
            logger.error(gmail_issue)
        else:
            try:
                access_token = _get_gmail_access_token(
                    client_id=gmail_client_id,
                    client_secret=gmail_client_secret,
                    refresh_token=gmail_refresh_token,
                    timeout=timeout,
                )

                msg = EmailMultiAlternatives(
                    subject=clean_subject,
                    body=clean_text,
                    from_email=sender,
                    to=[recipient],
                )
                if clean_html:
                    msg.attach_alternative(clean_html, "text/html")

                mime_bytes = msg.message().as_bytes()
                raw_b64 = base64.urlsafe_b64encode(mime_bytes).decode("ascii")

                try:
                    status_code, response_body = _send_via_gmail_api_once(
                        access_token=access_token,
                        raw_b64=raw_b64,
                        timeout=timeout,
                    )
                except urllib.error.HTTPError as first_exc:
                    if first_exc.code == 401:
                        # Cached access token expired early -> refresh once and retry
                        clear_oauth_token_cache()
                        access_token = _get_gmail_access_token(
                            client_id=gmail_client_id,
                            client_secret=gmail_client_secret,
                            refresh_token=gmail_refresh_token,
                            timeout=timeout,
                            force_refresh=True,
                        )
                        status_code, response_body = _send_via_gmail_api_once(
                            access_token=access_token,
                            raw_b64=raw_b64,
                            timeout=timeout,
                        )
                    else:
                        raise

                if status_code in (200, 201):
                    logger.info(
                        "GrainRise email sent via Gmail API to %s (HTTP %s)",
                        recipient,
                        status_code,
                    )
                    return True, None

                raise RuntimeError(f"Gmail API returned HTTP {status_code}: {response_body}")

            except urllib.error.HTTPError as exc:
                err_body = ""
                try:
                    err_body = exc.read().decode("utf-8", errors="replace")
                except Exception:
                    pass
                gmail_issue = f"Gmail API HTTP {exc.code} error: {err_body or exc.reason}"
                logger.error("Gmail API delivery to %s failed: %s", recipient, gmail_issue)
            except Exception as exc:
                gmail_issue = str(exc)
                logger.error("Gmail API delivery to %s failed: %s", recipient, gmail_issue)
    else:
        gmail_issue = (
            f"Gmail API not configured (missing environment variables: {', '.join(missing_gmail_creds)})"
        )
        logger.warning(gmail_issue)

    # On Render (where outbound SMTP ports 25/465/587 are blocked) OR on fatal OAuth errors,
    # fail fast with the exact Gmail API error instead of hanging 8s on unreachable SMTP.
    if _is_render_or_smtp_disabled() or is_fatal_email_auth_error(gmail_issue):
        return False, f"Failed to deliver email to {recipient}: {gmail_issue}"

    # ========================================================
    # 2. LOCAL DEVELOPMENT SMTP FALLBACK (Non-Render only)
    # ========================================================
    try:
        from django.core.mail.backends.smtp import EmailBackend as DjangoSMTPBackend

        smtp_connection = DjangoSMTPBackend(fail_silently=False)
        msg = EmailMultiAlternatives(
            subject=clean_subject,
            body=clean_text,
            from_email=sender or settings.DEFAULT_FROM_EMAIL,
            to=[recipient],
            connection=smtp_connection,
        )
        if clean_html:
            msg.attach_alternative(clean_html, "text/html")

        msg.send(fail_silently=False)
        logger.info("GrainRise email sent via local SMTP fallback to %s", recipient)
        return True, None

    except (smtplib.SMTPException, OSError, TimeoutError, Exception) as exc:
        err_msg = f"Failed to deliver email to {recipient}: [SMTP] {exc}. [{gmail_issue}]"
        logger.error(err_msg)
        return False, err_msg

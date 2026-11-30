from django.core.mail.backends.base import BaseEmailBackend

from .email_sender import send_grainrise_email


class GrainRiseGmailAPIEmailBackend(BaseEmailBackend):
    """
    Django EMAIL_BACKEND that routes all standard Django EmailMessage /
    EmailMultiAlternatives.send() calls through send_grainrise_email() (Gmail REST API over HTTPS).
    Eliminates SMTP-only dependencies across Render Free deployments.
    """

    def send_messages(self, email_messages):
        if not email_messages:
            return 0

        sent_count = 0
        for message in email_messages:
            html_content = None
            for alt_content, alt_mime in getattr(message, "alternatives", []) or []:
                if alt_mime == "text/html":
                    html_content = alt_content
                    break

            recipients = list(getattr(message, "to", []) or [])
            if not recipients:
                continue

            message_delivered = False
            for recipient in recipients:
                ok, err = send_grainrise_email(
                    subject=message.subject or "",
                    text_content=message.body or "",
                    html_content=html_content,
                    recipient_email=recipient,
                    from_email=getattr(message, "from_email", None),
                )
                if ok:
                    message_delivered = True
                elif not self.fail_silently:
                    raise RuntimeError(err or f"Failed to deliver email to {recipient}.")

            if message_delivered:
                sent_count += 1

        return sent_count

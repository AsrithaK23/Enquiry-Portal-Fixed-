
import email
import imaplib
import json
import os
import re
import urllib.error
import urllib.request

from email.header import decode_header
from email.utils import parseaddr


REQUIRED_MAIL_SETTINGS = (
    "IMAP_HOST",
    "IMAP_USERNAME",
    "IMAP_PASSWORD",
)


def missing_mail_settings():
    return [
        name
        for name in REQUIRED_MAIL_SETTINGS
        if not os.environ.get(name, "").strip()
    ]


def _decode(value):
    if not value:
        return ""

    parts = decode_header(value)
    decoded = []

    for text, encoding in parts:
        if isinstance(text, bytes):
            decoded.append(
                text.decode(
                    encoding or "utf-8",
                    errors="replace"
                )
            )
        else:
            decoded.append(text)

    return "".join(decoded)


def _html_to_text(html):
    text = re.sub(
        r"(?is)<(script|style).*?>.*?</\1>",
        " ",
        html
    )

    text = re.sub(r"(?s)<br\s*/?>", "\n", text)
    text = re.sub(r"(?s)</p\s*>", "\n", text)
    text = re.sub(r"(?s)<.*?>", " ", text)

    return re.sub(r"\s+", " ", text).strip()


def _message_body(message):
    plain = ""
    html = ""

    if message.is_multipart():

        for part in message.walk():

            disposition = (
                part.get("Content-Disposition") or ""
            ).lower()

            if "attachment" in disposition:
                continue

            content_type = part.get_content_type()
            payload = part.get_payload(decode=True)

            if not payload:
                continue

            charset = (
                part.get_content_charset() or "utf-8"
            )

            text = payload.decode(
                charset,
                errors="replace"
            )

            if content_type == "text/plain" and not plain:
                plain = text

            elif content_type == "text/html" and not html:
                html = text

    else:

        payload = message.get_payload(decode=True)

        if payload:
            charset = (
                message.get_content_charset() or "utf-8"
            )

            text = payload.decode(
                charset,
                errors="replace"
            )

            if message.get_content_type() == "text/html":
                html = text
            else:
                plain = text

    return (plain or _html_to_text(html)).strip()


def _connect_mailbox():
    missing = missing_mail_settings()

    if missing:
        raise RuntimeError(
            "Email intake is not configured. Missing: "
            + ", ".join(missing)
        )

    host = os.environ["IMAP_HOST"].strip()
    username = os.environ["IMAP_USERNAME"].strip()
    password = os.environ["IMAP_PASSWORD"].strip()

    mailbox = imaplib.IMAP4_SSL(
        host,
        timeout=20
    )

    try:
        mailbox.login(username, password)
        return mailbox

    except Exception:
        try:
            mailbox.logout()
        except Exception:
            pass
        raise


def fetch_unread_emails(limit=10, mark_seen=False):
    """
    Fetch unread emails using IMAP UIDs.

    Emails are NOT marked as read here.
    They should be marked as read only after
    their enquiries have been successfully saved.
    """

    folder = os.environ.get(
        "IMAP_FOLDER",
        "INBOX"
    ).strip()

    mailbox = _connect_mailbox()

    try:

        status, _ = mailbox.select(folder)

        if status != "OK":
            raise RuntimeError(
                f"Could not open mailbox folder: {folder}"
            )

        status, data = mailbox.uid(
            "search",
            None,
            "UNSEEN"
        )

        if status != "OK":
            raise RuntimeError(
                "Could not search mailbox for unread messages"
            )

        if not data or not data[0]:
            return []

        ids = data[0].split()

        ids = ids[
            -max(1, min(int(limit), 50)):
        ]

        emails = []

        for msg_id in ids:

            status, msg_data = mailbox.uid(
                "fetch",
                msg_id,
                "(BODY.PEEK[])"
            )

            if status != "OK":
                print(
                    f"[Email] Could not fetch UID {msg_id.decode()}"
                )
                continue

            raw = next(
                (
                    part[1]
                    for part in msg_data
                    if isinstance(part, tuple)
                    and isinstance(part[1], bytes)
                ),
                None
            )

            if raw is None:
                continue

            message = email.message_from_bytes(raw)

            sender_name, sender_email = parseaddr(
                _decode(message.get("From"))
            )

            emails.append({
                "message_id": (
                    message.get("Message-ID")
                    or msg_id.decode()
                ),

                # UID is used later to mark the email as read.
                "imap_id": msg_id.decode(),

                "in_reply_to": _decode(
                    message.get("In-Reply-To")
                ),

                "references": _decode(
                    message.get("References")
                ),

                "subject": (
                    _decode(message.get("Subject"))
                    or "(no subject)"
                ),

                "sender_name": (
                    sender_name
                    or sender_email
                    or "Email Sender"
                ),

                "sender_email": sender_email,

                "body": _message_body(message),
            })

        print(
            f"[Email] Fetched {len(emails)} unread emails."
        )

        return emails

    finally:

        try:
            mailbox.close()
        except Exception:
            pass

        try:
            mailbox.logout()
        except Exception:
            pass


def mark_emails_seen(message_ids):
    """
    Mark successfully processed messages as read.

    Uses IMAP UIDs rather than sequence numbers.
    """

    if not message_ids:
        return

    folder = os.environ.get(
        "IMAP_FOLDER",
        "INBOX"
    ).strip()

    mailbox = _connect_mailbox()

    try:

        status, _ = mailbox.select(folder)

        if status != "OK":
            raise RuntimeError(
                f"Could not open mailbox folder: {folder}"
            )

        for message_id in message_ids:

            if not message_id:
                continue

            status, _ = mailbox.uid(
                "store",
                str(message_id),
                "+FLAGS",
                "(\\Seen)"
            )

            if status != "OK":
                print(
                    f"[Email] Could not mark UID {message_id} as read."
                )

    finally:

        try:
            mailbox.close()
        except Exception:
            pass

        try:
            mailbox.logout()
        except Exception:
            pass


def send_reply(
    to_email: str,
    subject: str,
    body: str,
    in_reply_to: str = None,
    references: str = None
) -> dict:
    """Send a reply through Resend's HTTPS API."""
    api_key = os.getenv("RESEND_API_KEY", "").strip()
    sender = os.getenv("EMAIL_FROM", "").strip()

    missing = [
        name
        for name, value in (
            ("RESEND_API_KEY", api_key),
            ("EMAIL_FROM", sender),
        )
        if not value
    ]
    if missing:
        return {
            "sent": False,
            "error": (
                "Email sending is not configured. Missing: "
                + ", ".join(missing)
            )
        }

    if not to_email or not to_email.strip():
        return {
            "sent": False,
            "error": "A customer email address is required."
        }

    clean_subject = (
        subject or "Your enquiry"
    ).strip()

    if not re.match(
        r"^re\s*:\s*",
        clean_subject,
        flags=re.IGNORECASE
    ):
        clean_subject = f"Re: {clean_subject}"

    headers = {}

    if in_reply_to:
        reply_id = in_reply_to.strip()
        if not reply_id.startswith("<"):
            reply_id = f"<{reply_id}>"
        ref_parts = []
        if references:
            ref_parts.extend(
                re.findall(
                    r"<[^>]+>",
                    references
                )
            )

        if reply_id not in ref_parts:
            ref_parts.append(reply_id)
        headers["In-Reply-To"] = reply_id
        if ref_parts:
            headers["References"] = " ".join(ref_parts)

    payload = {
        "from": sender,
        "to": [to_email.strip()],
        "subject": clean_subject,
        "text": body or "",
    }
    if headers:
        payload["headers"] = headers

    request = urllib.request.Request(
        "https://api.resend.com/emails",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            response_data = json.loads(response.read().decode("utf-8"))

        resend_id = response_data.get("id") if isinstance(response_data, dict) else None
        if not resend_id:
            return {
                "sent": False,
                "error": "Resend returned success without an email ID."
            }

        return {"sent": True, "message_id": resend_id}

    except urllib.error.HTTPError as exc:
        try:
            detail = exc.read(1000).decode("utf-8", errors="replace")
        except Exception:
            detail = ""
        return {
            "sent": False,
            "error": f"Resend API returned HTTP {exc.code}: {detail or exc.reason}"
        }

    except urllib.error.URLError as exc:
        return {
            "sent": False,
            "error": f"Could not reach Resend API: {exc.reason}"
        }

    except Exception as exc:
        return {
            "sent": False,
            "error": f"Resend request failed: {exc}"
        }

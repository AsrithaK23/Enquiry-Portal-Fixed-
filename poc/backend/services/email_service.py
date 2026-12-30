
import email
import base64
import imaplib
import json
import os
import re
import uuid
from email.message import EmailMessage
from email.policy import SMTP
from urllib.parse import urlencode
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
    """Send a reply through the Gmail API using OAuth refresh credentials."""
    client_id = os.getenv("GMAIL_CLIENT_ID", "").strip()
    client_secret = os.getenv("GMAIL_CLIENT_SECRET", "").strip()
    refresh_token = os.getenv("GMAIL_REFRESH_TOKEN", "").strip()
    sender = os.getenv("GMAIL_SENDER_EMAIL", "").strip()

    missing = [
        name
        for name, value in (
            ("GMAIL_CLIENT_ID", client_id),
            ("GMAIL_CLIENT_SECRET", client_secret),
            ("GMAIL_REFRESH_TOKEN", refresh_token),
            ("GMAIL_SENDER_EMAIL", sender),
        )
        if not value
    ]
    if missing:
        return {
            "sent": False,
            "error": (
                "Gmail API sending is not configured. Missing: "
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

    message = EmailMessage(policy=SMTP)
    message["From"] = sender
    message["To"] = to_email.strip()
    message["Subject"] = clean_subject

    domain = sender.rsplit("@", 1)[-1] if "@" in sender else "localhost"
    rfc_message_id = f"<{uuid.uuid4()}@{domain}>"
    message["Message-ID"] = rfc_message_id

    if in_reply_to:
        reply_id = in_reply_to.strip()
        if not reply_id.startswith("<"):
            reply_id = f"<{reply_id}>"
        references_list = []
        if references:
            references_list.extend(re.findall(r"<[^>]+>", references))

        if reply_id not in references_list:
            references_list.append(reply_id)
        message["In-Reply-To"] = reply_id
        if references_list:
            message["References"] = " ".join(references_list)

    message.set_content(body or "")
    raw_message = base64.urlsafe_b64encode(
        message.as_bytes(policy=SMTP)
    ).decode("ascii")

    token_request = urllib.request.Request(
        "https://oauth2.googleapis.com/token",
        data=urlencode({
            "client_id": client_id,
            "client_secret": client_secret,
            "refresh_token": refresh_token,
            "grant_type": "refresh_token",
        }).encode("ascii"),
        headers={
            "Content-Type": "application/x-www-form-urlencoded",
            "Accept": "application/json",
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(token_request, timeout=10) as response:
            token_data = json.loads(response.read().decode("utf-8"))

        access_token = (
            token_data.get("access_token")
            if isinstance(token_data, dict)
            else None
        )
        if not access_token:
            return {
                "sent": False,
                "error": "Google OAuth did not return an access token."
            }

        gmail_request = urllib.request.Request(
            "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
            data=json.dumps({"raw": raw_message}).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {access_token}",
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
            method="POST",
        )

        with urllib.request.urlopen(gmail_request, timeout=10) as response:
            response_data = json.loads(response.read().decode("utf-8"))

        gmail_id = (
            response_data.get("id")
            if isinstance(response_data, dict)
            else None
        )
        if not gmail_id:
            return {
                "sent": False,
                "error": "Gmail API returned success without a message ID."
            }

        return {
            "sent": True,
            "message_id": rfc_message_id,
            "gmail_message_id": gmail_id,
        }

    except urllib.error.HTTPError as exc:
        return {
            "sent": False,
            "error": f"Google OAuth token refresh failed (HTTP {exc.code})."
            if exc.url == "https://oauth2.googleapis.com/token"
            else f"Gmail API send failed (HTTP {exc.code})."
        }

    except urllib.error.URLError as exc:
        return {
            "sent": False,
            "error": "Could not reach Google OAuth or Gmail API."
        }

    except Exception as exc:
        return {
            "sent": False,
            "error": f"Gmail API request failed: {type(exc).__name__}."
        }

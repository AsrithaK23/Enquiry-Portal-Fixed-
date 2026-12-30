
import email
import imaplib
import os
import re
import uuid
import smtplib

from email.header import decode_header
from email.utils import parseaddr
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart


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

    """
    Legacy Gmail SMTP sender.

    Render Free blocks outbound SMTP ports 465 and 587.
    SMTP errors are caught and returned rather than
    crashing the email import workflow.

    An HTTPS email API should replace this for production.
    """

    smtp_host = os.getenv(
        "SMTP_HOST",
        "smtp.gmail.com"
    )

    smtp_port = int(
        os.getenv("SMTP_PORT", "587")
    )

    username = os.getenv(
        "IMAP_USERNAME",
        ""
    ).strip()

    password = os.getenv(
        "IMAP_PASSWORD",
        ""
    ).strip()

    if not username or not password:
        return {
            "sent": False,
            "error": "Email sending credentials are missing."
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

    msg = MIMEMultipart("alternative")

    msg["Subject"] = clean_subject
    msg["From"] = username
    msg["To"] = to_email

    domain = (
        username.split("@")[-1]
        if "@" in username
        else "smart-enquiry-portal"
    )

    generated_msg_id = (
        f"<{uuid.uuid4()}@{domain}>"
    )

    msg["Message-ID"] = generated_msg_id

    if in_reply_to:

        reply_id = in_reply_to.strip()

        if not reply_id.startswith("<"):
            reply_id = f"<{reply_id}>"

        msg["In-Reply-To"] = reply_id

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

        msg["References"] = " ".join(ref_parts)

    msg.attach(
        MIMEText(body or "", "plain")
    )

    try:

        with smtplib.SMTP(
            smtp_host,
            smtp_port,
            timeout=8
        ) as server:

            server.ehlo()
            server.starttls()
            server.ehlo()

            server.login(
                username,
                password
            )

            server.sendmail(
                username,
                to_email,
                msg.as_string()
            )

        return {
            "sent": True,
            "message_id": generated_msg_id
        }

    except Exception as exc:

        print(
            f"[Email] SMTP sending failed: {exc}"
        )

        return {
            "sent": False,
            "error": str(exc)
        }

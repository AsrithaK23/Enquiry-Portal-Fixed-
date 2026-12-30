
from flask import Blueprint, jsonify, request
from database import db
from models import ActivityLog, Client, Enquiry, EmailLog
from datetime import datetime
import re

from services.ai_service import (
    analyse,
    generate_response,
    classify_and_summarise,
    generate_followup_draft,
)

from services.email_service import (
    fetch_unread_emails,
    send_reply,
    mark_emails_seen,
)

from services.thread_service import check_and_register_thread


automation_bp = Blueprint("automation", __name__)


# --------------------------------------------------
# Activity logging
# --------------------------------------------------

def log(enquiry_id, action):
    db.session.add(
        ActivityLog(
            enquiry_id=enquiry_id,
            action=action
        )
    )


# --------------------------------------------------
# Mark an email as read after successful processing
# --------------------------------------------------

def mark_seen_safely(mail, enabled):

    if not enabled:
        return

    imap_id = mail.get("imap_id")

    if not imap_id:
        return

    try:
        mark_emails_seen([imap_id])

    except Exception as e:
        print(
            f"[Email] Could not mark message as read: {e}"
        )


# --------------------------------------------------
# Save enquiry from incoming email
# --------------------------------------------------

def save_enquiry_from_email(
    mail,
    ai_result,
    thread_key=None,
    draft_response=""
):

    description = (
        f"Subject: {mail.get('subject', 'No Subject')}"
        f"\n\n{mail.get('body', 'No content')}"
    )

    email_address = (
        mail.get("from_email")
        or mail.get("sender_email", "unknown@example.com")
    ).strip().lower()

    customer_name = (
        mail.get("from_name")
        or mail.get("sender_name", "Customer")
    )

    client = Client.query.filter_by(
        email=email_address
    ).first()

    if not client:

        client = Client(
            name=customer_name,
            email=email_address
        )

        db.session.add(client)
        db.session.flush()

    enquiry = Enquiry(
        client_id=client.id,
        customer_name=customer_name,
        email=email_address,
        source="Email",
        description=description,
        category=ai_result.get("category", "General"),
        priority=ai_result.get("priority", "Medium"),
        ai_summary=ai_result.get("summary", ""),
        status="New",
        inbound_subject=mail.get("subject", ""),
        inbound_message_id=mail.get("message_id") or None,
        thread_key=thread_key,
        automation_state="Imported",
        suggested_response=(
            draft_response
            or ai_result.get("suggested_reply", "")
        ),
        reply_status="pending_manual"
    )

    db.session.add(enquiry)
    db.session.flush()

    log(
        enquiry.id,
        "Imported from unread email and AI response drafted"
    )

    return enquiry


# --------------------------------------------------
# Email sync endpoint
# --------------------------------------------------

@automation_bp.route(
    "/api/automation/email/sync",
    methods=["POST"]
)
def sync_emails():

    data = request.get_json(silent=True) or {}

    try:
        limit = max(
            1,
            min(int(data.get("limit", 10)), 50)
        )

    except (TypeError, ValueError):

        return jsonify({
            "error": "Email limit must be a number between 1 and 50."
        }), 400

    mark_seen = data.get("mark_seen", False) is True

    # Fetch without marking emails as read.
    # They will be marked read only after database saving.

    try:

        emails = fetch_unread_emails(
            limit=limit,
            mark_seen=False
        )

        print(
            f"[Email] Fetched {len(emails)} emails."
        )

    except Exception as e:

        db.session.rollback()

        print(
            f"[Email] Fetch error: {e}"
        )

        return jsonify({
            "error": f"Could not fetch emails: {str(e)}"
        }), 400

    results = []
    imported = []

    imported_count = 0
    skipped_count = 0
    failed_count = 0

    # --------------------------------------------------
    # Process each incoming email independently
    # --------------------------------------------------

    for mail in emails:

        try:

            message_id = mail.get(
                "message_id",
                ""
            )

            # ------------------------------------------
            # Duplicate prevention
            # ------------------------------------------

            if message_id:

                exists = Enquiry.query.filter_by(
                    inbound_message_id=message_id
                ).first()

                if not exists:

                    exists = EmailLog.query.filter_by(
                        message_id=message_id
                    ).first()

                if exists:

                    skipped_count += 1

                    mark_seen_safely(
                        mail,
                        mark_seen
                    )

                    continue

            email_address = (
                mail.get("from_email")
                or mail.get("sender_email", "unknown@example.com")
            ).strip().lower()

            customer_name = (
                mail.get("from_name")
                or mail.get("sender_name", "Customer")
            )

            subject = mail.get("subject", "")
            body = mail.get("body", "")

            full_text = (
                f"Subject: {subject}\n\n{body}"
                if subject
                else body
            )

            # ------------------------------------------
            # Check whether this is a new thread
            # ------------------------------------------

            is_first_contact, thread_key, existing_enquiry = (
                check_and_register_thread(
                    client_email=email_address,
                    category="General",
                    message_id=message_id,
                    in_reply_to=mail.get("in_reply_to", ""),
                    references=mail.get("references", ""),
                    subject=subject,
                    body=body
                )
            )

            # ------------------------------------------
            # NEW EMAIL THREAD
            # ------------------------------------------

            if is_first_contact or not existing_enquiry:

                # AI classification
                try:

                    ai_result = classify_and_summarise(
                        full_text,
                        customer_name=customer_name
                    )

                except Exception as e:

                    print(
                        f"[Email] AI classification error: {e}"
                    )

                    ai_result = {
                        "category": "General",
                        "priority": "Medium",
                        "summary": (
                            "Customer sent an enquiry "
                            "requiring review."
                        ),
                        "suggested_reply": (
                            f"Dear {customer_name},\n\n"
                            "Thank you for contacting us. "
                            "We have received your enquiry.\n\n"
                            "Our team will reach back shortly "
                            "to assist you.\n\n"
                            "Best regards,\n"
                            "Smart Enquiry Team"
                        )
                    }

                draft_text = ai_result.get(
                    "suggested_reply",
                    ""
                )

                # Create enquiry
                enquiry = save_enquiry_from_email(
                    mail,
                    ai_result,
                    thread_key,
                    draft_response=draft_text
                )

                # Record incoming email
                if message_id:

                    db.session.add(
                        EmailLog(
                            sender=email_address,
                            subject=subject,
                            message_id=message_id,
                            enquiry_id=enquiry.id
                        )
                    )

                # --------------------------------------
                # CRITICAL: SAVE BEFORE SENDING REPLY
                # --------------------------------------

                db.session.commit()

                print(
                    f"[Email] Enquiry {enquiry.id} "
                    "saved successfully."
                )

                imported_count += 1
                imported.append(enquiry)

                # --------------------------------------
                # Attempt auto-reply after saving
                # --------------------------------------

                send_result = {
                    "sent": False,
                    "error": "Automatic email sending was not attempted."
                }

                try:

                    send_result = send_reply(
                        to_email=email_address,
                        subject=subject,
                        body=draft_text,
                        in_reply_to=message_id,
                        references=mail.get("references", "")
                    )

                except Exception as e:

                    print(
                        f"[Email] Auto-reply exception: {e}"
                    )

                    send_result = {
                        "sent": False,
                        "error": str(e)
                    }

                # Update reply status without undoing import
                enquiry.reply_status = (
                    "auto_sent"
                    if send_result.get("sent")
                    else "send_failed"
                )

                if send_result.get("sent"):

                    log(
                        enquiry.id,
                        "Auto-reply sent for new enquiry thread"
                    )

                    if send_result.get("message_id"):

                        db.session.add(
                            EmailLog(
                                sender="CRM",
                                subject=f"Re: {subject}",
                                message_id=send_result.get(
                                    "message_id"
                                ),
                                enquiry_id=enquiry.id
                            )
                        )

                else:

                    error_message = send_result.get(
                        "error",
                        "Unknown email sending error"
                    )

                    log(
                        enquiry.id,
                        f"Auto-reply failed: {error_message}"
                    )

                    print(
                        f"[Email] Enquiry {enquiry.id} "
                        f"saved, but reply failed: {error_message}"
                    )

                # Save reply status
                db.session.commit()

                # Mark email read only after successful import
                mark_seen_safely(
                    mail,
                    mark_seen
                )

                results.append({
                    "enquiry_id": enquiry.id,
                    "client": email_address,
                    "category": ai_result.get(
                        "category",
                        "General"
                    ),
                    "is_first_contact": True,
                    "reply_status": enquiry.reply_status
                })

            # ------------------------------------------
            # FOLLOW-UP EMAIL
            # ------------------------------------------

            else:

                enquiry = existing_enquiry

                clean_body = re.sub(
                    r"(?m)^[ \t]*>[^\r\n]*[\r\n]?",
                    "",
                    body or ""
                )

                clean_body = re.sub(
                    r"(?is)\nOn .*?wrote:\s*.*$",
                    "",
                    clean_body
                ).strip() or body.strip()

                timestamp = datetime.utcnow().strftime(
                    "%Y-%m-%d %H:%M"
                )

                followup_note = (
                    f"\n\n--- Customer Follow-up "
                    f"({timestamp}) ---\n{clean_body}"
                )

                enquiry.description = (
                    (enquiry.description or "").strip()
                    + followup_note
                )

                enquiry.updated_at = datetime.utcnow()

                if enquiry.status in (
                    "New",
                    "Resolved",
                    "Closed"
                ):
                    enquiry.status = "In Discussion"

                # Generate follow-up draft
                try:

                    followup_draft = generate_followup_draft(
                        enquiry=enquiry,
                        customer_name=customer_name,
                        message_body=body
                    )

                except Exception as e:

                    print(
                        f"[Email] Follow-up draft error: {e}"
                    )

                    followup_draft = (
                        "Thank you for your follow-up. "
                        "Our team will review your message "
                        "and get back to you."
                    )

                enquiry.suggested_response = followup_draft
                enquiry.reply_status = "pending_manual"

                log(
                    enquiry.id,
                    "Follow-up email received. "
                    "Auto-reply skipped; draft saved for manual review."
                )

                if message_id:

                    db.session.add(
                        EmailLog(
                            sender=email_address,
                            subject=subject,
                            message_id=message_id,
                            enquiry_id=enquiry.id
                        )
                    )

                # Save follow-up before marking it read
                db.session.commit()

                imported_count += 1
                imported.append(enquiry)

                mark_seen_safely(
                    mail,
                    mark_seen
                )

                results.append({
                    "enquiry_id": enquiry.id,
                    "client": email_address,
                    "category": enquiry.category,
                    "is_first_contact": False,
                    "is_followup": True,
                    "reply_status": "pending_manual"
                })

        except Exception as e:

            # Roll back only the current failed email operation.
            db.session.rollback()

            failed_count += 1

            print(
                f"[Email] Failed to process message "
                f"{mail.get('message_id', 'unknown')}: {e}"
            )

            results.append({
                "client": mail.get("sender_email", "Unknown"),
                "error": str(e),
                "status": "failed"
            })

            # Continue processing the remaining emails.
            continue

    print(
        f"[Email] Sync completed. "
        f"Imported: {imported_count}, "
        f"Skipped: {skipped_count}, "
        f"Failed: {failed_count}"
    )

    return jsonify({
        "synced": imported_count,
        "skipped": skipped_count,
        "failed": failed_count,
        "imported": [
            enquiry.to_dict(include_logs=False)
            for enquiry in imported
        ],
        "results": results
    }), 200


# --------------------------------------------------
# Test endpoint
# --------------------------------------------------

@automation_bp.route(
    "/api/automation/test",
    methods=["GET"]
)
def test_route():

    return jsonify({
        "message": "Automation route is working!",
        "status": "ok"
    }), 200


# --------------------------------------------------
# Manual reply endpoint
# --------------------------------------------------

@automation_bp.route(
    "/api/automation/enquiries/<int:id>/reply",
    methods=["PUT", "POST"]
)
def manual_reply(id):

    enquiry = Enquiry.query.get_or_404(id)

    data = request.get_json(silent=True) or {}

    draft = (
        data.get("body")
        or enquiry.suggested_response
        or ""
    ).strip()

    if not draft:

        return jsonify({
            "error": "Reply body is required"
        }), 400

    enquiry.suggested_response = draft

    # Save edited draft without sending
    if request.method == "PUT" or not data.get("send"):

        db.session.commit()

        return jsonify(
            enquiry.to_dict(include_logs=False)
        ), 200

    if not enquiry.email:

        return jsonify({
            "error": "This enquiry has no customer email address"
        }), 400

    try:

        result = send_reply(
            to_email=enquiry.email,
            subject=(
                enquiry.inbound_subject
                or "Your enquiry"
            ),
            body=draft,
            in_reply_to=enquiry.inbound_message_id,
            references=enquiry.thread_key
        )

    except Exception as e:

        print(
            f"[Email] Manual reply exception: {e}"
        )

        result = {
            "sent": False,
            "error": str(e)
        }

    enquiry.reply_status = (
        "auto_sent"
        if result.get("sent")
        else "send_failed"
    )

    log(
        enquiry.id,
        "Manual reply sent"
        if result.get("sent")
        else (
            "Manual reply failed: "
            + result.get("error", "Unknown error")
        )
    )

    if result.get("sent") and result.get("message_id"):

        db.session.add(
            EmailLog(
                sender="CRM",
                subject=(
                    enquiry.inbound_subject
                    or "Your enquiry"
                ),
                message_id=result.get("message_id"),
                enquiry_id=enquiry.id
            )
        )

    db.session.commit()

    if not result.get("sent"):

        return jsonify({
            "error": result.get(
                "error",
                "Unable to send reply"
            ),
            "reply_status": "send_failed"
        }), 502

    return jsonify(
        enquiry.to_dict(include_logs=False)
    ), 200


# --------------------------------------------------
# Legacy sync endpoint
# --------------------------------------------------

@automation_bp.route(
    "/api/automation/email/sync-old",
    methods=["POST"]
)
def sync_email_old():

    data = request.get_json(silent=True) or {}

    try:

        limit = max(
            1,
            min(int(data.get("limit", 10)), 50)
        )

    except (TypeError, ValueError):

        return jsonify({
            "error": "Email limit must be a number between 1 and 50."
        }), 400

    mark_seen = data.get("mark_seen", False) is True

    try:

        messages = fetch_unread_emails(
            limit=limit,
            mark_seen=False
        )

    except Exception as e:

        return jsonify({
            "error": str(e)
        }), 400

    imported = []
    skipped = 0
    failed = 0

    for message in messages:

        try:

            message_id = message.get(
                "message_id"
            ) or None

            if message_id:

                exists = Enquiry.query.filter_by(
                    inbound_message_id=message_id
                ).first()

                if exists:

                    skipped += 1

                    mark_seen_safely(
                        message,
                        mark_seen
                    )

                    continue

            description = (
                f"Subject: {message.get('subject', '')}"
                f"\n\n{message.get('body', '')}"
            )

            ai = analyse(description)

            enquiry = Enquiry(
                customer_name=message.get(
                    "sender_name",
                    "Unknown"
                ),
                email=message.get(
                    "sender_email",
                    "unknown@example.com"
                ),
                source="Email",
                description=description,
                category=ai["category"],
                priority=ai["priority"],
                ai_summary=ai["ai_summary"],
                status="New",
                inbound_subject=message.get(
                    "subject",
                    ""
                ),
                inbound_message_id=message_id,
                automation_state="Imported",
                reply_status="pending_manual"
            )

            enquiry.suggested_response = (
                generate_response(enquiry)
            )

            db.session.add(enquiry)
            db.session.flush()

            log(
                enquiry.id,
                "Imported from unread email and AI response drafted"
            )

            if message_id:

                db.session.add(
                    EmailLog(
                        sender=message.get(
                            "sender_email",
                            ""
                        ),
                        subject=message.get(
                            "subject",
                            ""
                        ),
                        message_id=message_id,
                        enquiry_id=enquiry.id
                    )
                )

            db.session.commit()

            imported.append(enquiry)

            mark_seen_safely(
                message,
                mark_seen
            )

        except Exception as e:

            db.session.rollback()
            failed += 1

            print(
                f"[Email] Legacy sync error: {e}"
            )

    return jsonify({
        "imported_count": len(imported),
        "skipped_count": skipped,
        "failed_count": failed,
        "imported": [
            enquiry.to_dict(include_logs=False)
            for enquiry in imported
        ]
    }), 200

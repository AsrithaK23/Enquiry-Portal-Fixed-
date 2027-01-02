### Email Automation – Updated Implementation

**1. Incoming Email Handling (Gmail IMAP)**
- We continue to use Gmail IMAP to receive incoming emails.
- The system connects to the `nas4.crm@gmail.com` inbox.
- It fetches unread emails from the inbox.
- Extracts sender name, sender email, subject and email body.
- Checks for duplicate emails to avoid creating duplicate enquiries.
- Identifies whether an incoming email is a new enquiry or a follow-up to an existing enquiry.

**2. AI-Based Enquiry Processing**
- New incoming emails are analysed using the existing AI classification and summarisation functionality.
- The system identifies the enquiry category, priority and summary.
- A new enquiry is automatically created in the database.
- Follow-up emails are associated with the relevant existing enquiry.

**3. Automatic Email Replies – Changed from SMTP to Gmail API**

Initially, we implemented outgoing email communication using Gmail SMTP.

However, during deployment on Render, we faced SMTP connectivity issues (`Network is unreachable`).

To resolve this, we migrated outgoing email sending from SMTP to the official Gmail API using OAuth 2.0 authentication.

Current implementation:
- Uses Gmail API's `messages.send` endpoint.
- Uses OAuth 2.0 credentials and a refresh token to obtain access tokens.
- Sends automated replies from `nas4.crm@gmail.com`.
- Preserves email reply headers for email threading.
- Handles sending errors without losing the enquiry saved in the database.

**4. Manual Email Replies**
- Admins can still send manual replies through the admin dashboard.
- Manual replies also use the Gmail API.
- Both automatic and manual replies use the same `send_reply()` function in `services/email_service.py`.

**5. Email Sync and Duplicate Handling**
- Admins can trigger email synchronisation from the Email Automation page.
- The system fetches unread emails and processes them.
- Duplicate detection prevents the same email from being imported again.
- Imported emails are not automatically marked as read by default. This is controlled by the optional `mark_seen` setting.

### Updated Email Technology Stack

| Function | Technology |
|---|---|
| Incoming email retrieval | Gmail IMAP |
| Outgoing email sending | Gmail API |
| Authentication | OAuth 2.0 |
| AI classification and summarisation | Groq API |
| Backend integration | Python Flask |
| Database storage | Flask-SQLAlchemy / PostgreSQL |

### Important Deployment Configuration

The Render backend now requires these Gmail API environment variables:

- `GMAIL_CLIENT_ID`
- `GMAIL_CLIENT_SECRET`
- `GMAIL_REFRESH_TOKEN`
- `GMAIL_SENDER_EMAIL`

`GMAIL_SENDER_EMAIL` is set to `nas4.crm@gmail.com`.

Existing IMAP environment variables are still required for incoming email retrieval.

The old `RESEND_API_KEY` and `EMAIL_FROM` variables are no longer used by the outgoing email sender.

Please update the README's architecture description, email workflow, technology stack and deployment environment-variable section accordingly.

**Important:** Don't document SMTP as the current outgoing email mechanism. It was the initial implementation; Gmail API with OAuth 2.0 is the current deployed implementation.

# Ticketing System Backend

## Run locally

Configure `MONGO_URI` and `JWT_SECRET` in a local `.env` file, then run:

```sh
npm install
npm run dev
```

The server defaults to port `8080`; set `PORT=5050` if using the frontend's
default API URL, or configure `VITE_API_URL` in the frontend instead.

Set `REDIS_URL` to a Redis Cloud URL (including `rediss://` when required) to
store OTPs and resend counters in Redis. Without it, local development uses
in-memory storage, which is not shared across server instances.
Set `OTP_ENCRYPTION_KEY` to a base64-encoded 32-byte random key; generate one
with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
OTP values are encrypted with AES-256-GCM before they are stored. Keep this key
stable and secret; rotating it invalidates OTPs already issued.

Password login allows five unsuccessful attempts, then locks that registered
account for 24 hours. Failed-attempt counters and lock expiry are stored on the
user record, so they survive backend restarts; successful password login after
the lock expires clears the counter.

All outgoing email—OTP and ticket notifications—is sent through Google Apps
Script. Configure `GOOGLE_APPS_SCRIPT_URL` with the deployed web-app `/exec`
URL and `GOOGLE_APPS_SCRIPT_SECRET` with a long random shared secret. No SMTP
credentials or Google App Password are required. OTP and ticket notifications
use reusable HTML email layouts with plain-text alternatives. For a new ticket,
Apps Script sends a Gmail draft and reads the actual sent GmailMessage and its
GmailThread. The returned provider thread ID and message metadata are stored on
the ticket. Later ticket emails use `GmailApp.getThreadById()` and
`GmailThread.reply()`; an unavailable saved thread fails rather than silently
starting a separate conversation. After updating its source and manifest,
reauthorize the Gmail scope and redeploy Apps Script as a new version.
Emails are queued in the backend so HTTP requests do not wait for delivery;
this in-process queue is not durable across backend restarts.

For two-way ticket email, set `TICKET_REPLY_ADDRESS` to the Gmail inbox used by
Apps Script. Outbound mail sets its reply-to address to a ticket-specific
plus-address, for example
`your-account+TKT-YYYY-NNNNNN-randomtoken@gmail.com`, which routes replies back
to the same Gmail inbox. For a custom domain, use a mailbox that accepts
plus-addresses or configure an alias/catch-all that routes them to the Apps
Script inbox. In Apps Script, set the `GOOGLE_APPS_SCRIPT_SECRET` script
property to the same value configured in the backend, and set
`TICKET_EMAIL_BACKEND_URL` to the publicly reachable
`/api/webhooks/apps-script` endpoint. Deploy the project as a web app that
executes as your account and is accessible to anyone; the shared secret
authenticates outbound OTP requests and inbound webhook posts. Run
`authorizeTicketEmail` once to grant Gmail and external-request access, then run
`installReplyPollingTrigger`. The five-minute Gmail trigger scans recent inbox threads for ticket-specific
plus-addresses and forwards matching messages to the backend. The backend
validates the ticket token and sender against the requester or authorized staff,
stores sender, subject, message ID, Gmail message timestamp, polling/received
timestamp, RFC Message-ID, In-Reply-To, References, Gmail Authentication-Results,
original plain-text body, and supported attachments, and avoids duplicate
replies by Gmail message ID. Outbound ticket emails include a per-ticket secure
Reply-To address and ticket-identifying headers.
Inbound mail is accepted only when its ticket token and authorized sender match
and Gmail reports `dmarc=pass`; messages without a passing DMARC result are
rejected. Email bodies are processed as plain text, common quoted-history
blocks are removed from the conversation reply, and the bounded original body
is retained for troubleshooting. A valid customer email reply reopens a
Resolved or Closed ticket. Unrelated messages are ignored. Failed processing
is logged and the Gmail message remains eligible for the next poll.

Ticket creation notifies the requester, assignment and reassignment notify the
new assignee, public support replies notify the requester, and every staff
status change notifies the requester. Internal notes are never emailed to
customers. Ticket messages use a secure, ticket-specific Reply-To address as
the ticket matching/threading identifier.

The Apps Script source is in `google-apps-script/Code.gs`. Google Apps Script
execution quotas apply to inbound polling. The retry queue runs in the backend
process and pending email jobs are not persisted across a restart.

### Google Apps Script email setup

1. Create a project at `script.google.com` and copy
   `google-apps-script/Code.gs` into its editor. Enable the manifest file and
   copy `google-apps-script/appsscript.json` into it.
2. Add Script Properties named `GOOGLE_APPS_SCRIPT_SECRET` (the same random
   secret used by the backend) and `TICKET_EMAIL_BACKEND_URL` (the publicly
   reachable backend `/api/webhooks/apps-script` URL).
3. Run `authorizeTicketEmail` once and grant Gmail and external request
   permissions. Deploy as a web app that executes as your
   account and is accessible to anyone; put its `/exec` URL in backend
   `GOOGLE_APPS_SCRIPT_URL`.
4. Set backend `GOOGLE_APPS_SCRIPT_SECRET` to the same Script Property value.
   Run `installReplyPollingTrigger` once to start five-minute inbound polling.
5. Set `TICKET_REPLY_ADDRESS` to the Gmail inbox used by Apps Script, and
   ensure the backend webhook is publicly reachable.

Access JWTs use `JWT_ACCESS_SECRET` and `JWT_ACCESS_EXPIRES` when set, falling
back to `JWT_SECRET`; refresh JWTs use `JWT_REFRESH_SECRET` and
`JWT_REFRESH_EXPIRES`, falling back to `JWT_SECRET`. Use strong, distinct
secrets in production and never commit `.env`.

Phone OTPs currently have no SMS provider adapter; in non-production mode only,
the phone OTP is exposed in the API response to permit local testing. Connect
an SMS provider before using phone verification in production.

## Auth endpoints

- `POST /api/auth/register`
- `POST /api/auth/verify-email-otp`
- `POST /api/auth/verify-phone-otp`
- `POST /api/auth/login`
- `POST /api/auth/login/email-otp` and `/api/auth/login/email-otp/verify` (all roles)
- `POST /api/auth/login/phone-otp` and `/api/auth/login/phone-otp/verify`
- `POST /api/auth/forgot-password` and `/api/auth/reset-password`
- `POST /api/auth/resend-otp`
- `POST /api/auth/refresh`
- `POST /api/auth/logout` (Bearer access token required)

## Tickets

Customer ticket creation requires authentication and accepts multipart form
fields `subject`, `description`, `category`, `priority`, and optional repeated
`attachments` files (up to five, 5 MB each; PDF, PNG, JPG/JPEG, or TXT).
Attachments are stored under `uploads/tickets` and served only through an
authorization-checked download endpoint. Back up this directory with the
database in deployments.

Tickets begin in `Open`; built-in Technical Support, Billing, Account, and
General categories are seeded at startup. Admins may add custom categories and
assign or reassign tickets to available Agents or Admins. Public replies,
staff-only internal notes, status transitions, assignments, and close/reopen
events appear chronologically in the conversation. Conversation APIs return
50 items per page and allow earlier messages to be loaded on demand. Authenticated
Socket.IO ticket rooms push new replies and status updates after checking ticket
access; reconnecting clients still load current state through the HTTP API.
Authorized ticket detail endpoints also return the complete chronological thread
alongside ticket metadata. Customer responses omit internal notes and private
activity; staff detail responses include them.

Ticket data is split across `Ticket`, `TicketMessage`, and `TicketActivity`
collections; email delivery and inbound processing are recorded in `EmailEvent`.
Categories include an active flag and timestamps. The User schema retains
separate email/phone verification, password lockout, and refresh-token state;
OTP values remain encrypted, while OTP attempts and resend rate limits use
Redis (or the documented local in-memory fallback). On startup, the backend migrates
existing embedded ticket replies, activity, and ticket attachments into the
new collections before accepting requests. Keep a database backup before the
first startup after upgrading.

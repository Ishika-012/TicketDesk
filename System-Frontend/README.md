# Ticketing System Frontend

## Run locally

Start the backend from `backend` with `npm run dev`, then start this app with
`npm run dev`. The frontend defaults to `http://localhost:5050` for the API.
To use a different backend URL, set `VITE_API_URL` in a local `.env` file in
this directory.

## Authentication

The registration flow requests email and phone OTP verification before login.
All roles can choose either direct email/password login or email OTP login;
password login does not send an OTP. Password reset is at `/forgot-password`.
Access tokens are refreshed through the backend refresh endpoint, and protected
API and Socket.IO connections use the access token.

Customer pages support creating tickets with priorities and attachments,
viewing a chronologically paginated conversation, replying, and closing or
reopening tickets. Assigned Agents and Admins can send public replies or
staff-only internal notes. Authenticated Socket.IO rooms deliver new ticket
messages and status updates in real time. Agent and Admin dashboards are at
`/agent-home` and `/admin-home`; admins can assign work, create agent accounts,
and add categories.

Configure Google Apps Script in the backend `.env` to send OTP and ticket
emails. Set up the Apps Script Gmail reply polling trigger for inbound ticket
replies. See the backend README for setup steps. Phone OTPs currently have no
SMS provider; development responses include a phone-only test code.

## Tooling

Run `npm run build` and `npm run lint` to validate frontend changes.

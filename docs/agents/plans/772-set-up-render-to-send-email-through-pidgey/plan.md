# Plan: Set up Render to send email through Pidgey

Issue: [772-set-up-render-to-send-email-through-pidgey.md](../../issues/772-set-up-render-to-send-email-through-pidgey.md)

## Overview
Add a production runbook for sending email through Pidgey. The release, the API token and the Render variables are manual steps done by the owner, following that runbook.

## Context
The `pidgey` send method (#774) is merged but not in the live release, 0.14.0. No code changes. The variables are described in `docs/agents/environment-variables/backend.md`, and the send method in `docs/agents/modules/mail.md`. Only documentation changes in the repository, so no specialist agent is involved.

## Implementation Steps

### Step 1 — Write the runbook
In `backend-setup.md`, add a section "Sending production email through Pidgey" covering, from the issue:

- Precondition: a release with the `pidgey` method is deployed (the first after 0.14.0, published with `scripts/release.sh`, see `architecture/infra/releases.md`). The same tag pipeline deploys the proxy rule that gives the admin "send recovery email" route its longer timeout.
- Order: check that `FRONTEND_BASE_URL` is the public HTTPS address, create a token with the `send` scope only for an integration with an active SMTP connection, then set `KERGHAN_EMAILS_ENABLED`, `KERGHAN_EMAIL_METHOD`, `KERGHAN_EMAIL_PIDGEY_URL` and `KERGHAN_EMAIL_PIDGEY_TOKEN` in the Render dashboard in a single save.
- Edge cases: HTTPS only; leave `KERGHAN_EMAIL_TIMEOUT_MS` unset; SMTP variables can stay; a bad token may only show when a send fails.
- Verification: boot log, admin "send recovery email", then a self-service recovery and password reset.
- Rollback: disable, or return to `native`; remove `KERGHAN_EMAIL_METHOD` before redeploying 0.14.0 or older.
- Token rotation: create, replace, revoke.

Use placeholders only: no real URL or token.

### Step 2 — Update the index
Mention the Pidgey setup in the page title and in the "Backend setup" row of the environment variables hub.

## Files to Change
- `docs/agents/environment-variables/backend-setup.md` — new runbook section and title.
- `docs/agents/environment-variables.md` — update the index row.

## Notes
- The pull request must reference the issue without closing it (`Refs #772`, not `Fix #772`): the acceptance criteria are met only after the owner's manual steps and a successful production email.
- The names of the variables already set on the Render service were not checked during planning.

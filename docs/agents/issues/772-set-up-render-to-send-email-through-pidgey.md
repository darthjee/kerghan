## Description

Configure the production service on Render so that Kerghan sends email through Pidgey, using the `pidgey` send method of the backend.

## Scope

In scope:

- Publish and deploy a release that has the `pidgey` send method (#774). The live release, 0.14.0, does not have it.
- Create a Pidgey API token with the `send` scope only, for an integration with an active SMTP connection (manual, done by the owner).
- On the Render service `kerghan`, set `KERGHAN_EMAILS_ENABLED=true`, `KERGHAN_EMAIL_METHOD=pidgey`, `KERGHAN_EMAIL_PIDGEY_URL` and `KERGHAN_EMAIL_PIDGEY_TOKEN` (manual, done by the owner). The URL of the Pidgey instance is provided at setup time.
- Add a short production runbook for this setup (order of steps, verification, rollback, token rotation) to `docs/agents/environment-variables/backend-setup.md`.

Out of scope:

- Backend, frontend or proxy code changes.
- The standalone distribution (email stays disabled there) and the development environment.
- Setting up the Pidgey instance, its SMTP connection or its `From:` address.

## Solution

The owner sets the values in the Render dashboard, so that the token never passes through the repository or an agent. Scripting it through the Render API and keeping the variables in a Blueprint were considered and left out: it is a one-time change to one service.

Order of steps:

1. Release and deploy the first version after 0.14.0, and check that the proxy configuration of that release is deployed too (the admin "send recovery email" route needs its longer timeout).
2. Check that `FRONTEND_BASE_URL` is the public HTTPS address of production, since the reset link is built from it.
3. Create the token.
4. Set the four variables in a single save. Enabling email without a valid URL and token makes the backend fail to boot.

## Edge cases

- `KERGHAN_EMAIL_PIDGEY_URL` must be HTTPS.
- Leave `KERGHAN_EMAIL_TIMEOUT_MS` unset. With `pidgey` it bounds each attempt (default 30 s), so a value chosen for SMTP would be too short.
- SMTP variables already on the service are not read by `pidgey` and can stay.
- A revoked or wrong token does not necessarily fail the boot. Sends fail: the self-service recovery only logs the error, while the admin "send recovery email" route reports it.

## Compatibility and rollback

- To stop sending, set `KERGHAN_EMAILS_ENABLED=false`.
- To go back to `native`, set `KERGHAN_EMAIL_METHOD=native`. This only works if the SMTP variables and `KERGHAN_EMAIL_FROM` are set.
- Before redeploying 0.14.0 or older, remove `KERGHAN_EMAIL_METHOD`: older versions fail to boot with an unknown method.

## Security

- The token is a secret: it has only the `send` scope, lives only in the Render environment variables and is never committed.
- Pidgey sees the recipient address and the password reset link, so the instance must be a trusted one, set by the operator.
- To rotate the token: create a new one, replace it on Render, then revoke the old one.

## Verification

- The boot log says that email is enabled, with the `pidgey` method and the Pidgey host.
- Send a recovery email from the admin route first, since it reports failures at once.
- Then request a password recovery as a user, and use the link to reset the password.

No automated tests are added: the send method is already covered, and this issue changes only configuration and documentation.

## Acceptance criteria

- A password recovery email requested in production arrives, and its link works.
- The rollback steps are written in the runbook.

## Dependencies

A release that includes the `pidgey` send method (#774) must be deployed before the variables are set.

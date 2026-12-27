## Description

Kerghan sends email over SMTP only (`MailModule`, `NativeEmailMethod` with nodemailer). Add `pidgey-client` 0.4.0 to the backend and a second send method, `pidgey`, so that production can send email through a Pidgey.

## Scope

- Add `pidgey-client` to the backend, pinned to `0.4.0`, installed through `docker-compose`.
- Add a `pidgey` `EmailMethod` next to `native`, selected by `KERGHAN_EMAIL_METHOD`. `native` stays the default.
- New settings `KERGHAN_EMAIL_PIDGEY_URL` and `KERGHAN_EMAIL_PIDGEY_TOKEN`, both required when email is enabled and the method is `pidgey`. Boot fails, naming the missing ones.
- With `pidgey`, the SMTP settings and `KERGHAN_EMAIL_FROM` are not required. Pidgey decides the `From:` address, so a `from` value is ignored.
- Errors are thrown as today, so callers keep their behaviour.
- Give the admin "send recovery email" route a longer proxy timeout (see **Timeouts**).
- Update `docs/agents/modules/mail.md`, `docs/agents/environment-variables/backend.md`, `docs/agents/architecture/proxy.md` and `.env.dev.sample`.

Out of scope: the standalone distribution's email settings, replacing SMTP, choosing among several Pidgey integrations (no `integration` field is sent), new email templates, new frontend behaviour.

## Solution

### Method setup

- Only the configured method is set up at boot: the registry holds a single entry, keyed by the configured method. A per-call `method` override naming any other method fails, enabled or disabled. No caller uses the override today.
- When email is disabled, the Pidgey settings are not required and no client is built.
- With `pidgey` there is no SMTP transport, so the boot log must not rely on the transport to decide between "enabled" and "disabled". It states the method and the host only.
- The URL and token are validated by building the client at boot. A `CLIENT_CONFIGURATION` error is rethrown naming the `KERGHAN_EMAIL_PIDGEY_*` settings (the library's message never contains the token). Do not duplicate the library's URL rules.
- HTTPS only (the library allows plain HTTP on loopback). `allowInsecureHttp` is not exposed.
- Identify the application as `kerghan/<version>` through the `application` option, reading the version from the backend's `package.json` at runtime (it is outside `rootDir`, so it cannot be imported).

### Sending

- Send `to`, `subject`, `text` and `html`.
- Retries and idempotency keys: the library defaults. `retryAmbiguous` stays off, so a retry never duplicates an email. No own idempotency key, no retry loop.
- Pidgey returns no message id, so the result has none.
- The existing header-injection guards stay as they are.

### Timeouts

- Per attempt: `KERGHAN_EMAIL_TIMEOUT_MS`, defaulting to 30000 for `pidgey` (the SMTP default stays 10000).
- Whole call: a fixed 45 seconds, as `AbortSignal.timeout` on each `send`.
- `.env.dev.sample` currently sets `KERGHAN_EMAIL_TIMEOUT_MS=10000`. Leave it blank there, so each method gets its own default.
- The proxy's backend rule times out at 10 s, but `POST /admin/users/:id/send-recovery-email.json` waits for the send. Add a rule for that route only (regex matcher on the method and path, placed before the backend rule) with a 55 s timeout and the same prepend middlewares, and load it from the three places that load `backend.php`: `proxy/prod_configuration/configure.php`, `proxy/dev_configuration/configure.php` (through `shared_rules`) and `standalone/vault/tent/configuration/configure.php`. Every other route keeps 10 s. The route is admin-only, so the extra worker time is negligible.
- The public password recovery request sends through an event listener and does not wait for the send.

### Logging

On failure, add the error `code`, `statusCode` and `possiblySent` to the existing log line when present. Never log the token, the response `body` or the error object itself.

### Alternatives considered

- Bounding the whole call below the proxy's 10 s: rejected, because cutting a slow send leaves its delivery unknown.
- Raising the timeout of every backend route: rejected, because a hung backend would tie up the proxy workers shared with the frontend.
- Sending the admin email asynchronously: rejected, because it changes what the admin is told (`sent`).

## Backward compatibility

`native` stays the default and its settings and behaviour do not change. The only visible differences are the single-entry registry and the longer proxy timeout on one admin route.

## Testing

- Unit specs for the configuration (required settings per method, timeout defaults, disabled with `pidgey`).
- Unit specs for the `pidgey` method with a mocked client, including the abort signal and the absent message id.
- Unit specs for the added error log fields, with no token or body leaked.
- Proxy tests for the new rule's timeout and matcher; the existing test keeps asserting 10 s for the backend rule.
- `pidgey-client` is ESM-only and Jest runs CommonJS, so it needs the same transform as `deku-swarm` in `backend/jest.base.cjs`.
- No real sends in CI.

## Security

The token is a secret held only in the backend environment. It never appears in logs, responses or the repository. Pidgey sees the recipient and the password reset link, as an SMTP relay does.

## Dependencies

- `pidgey-client` 0.4.0 was published on 2026-12-27, so the issue is no longer blocked. It has no runtime dependencies and ships its types.
- It needs Node.js 22.12 or later. The runtime and CI images ship 22.23.4, so no image change is needed.
- The client guides are in `docs/agents/external/pidgey-nodejs/`.

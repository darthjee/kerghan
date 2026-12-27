# Send method, wiring and logging

- `PidgeyEmailMethod` implements `EmailMethod` over an injected client. It sends only `to`, `subject`, `text` and `html` (`from` is ignored), passes `{ signal: AbortSignal.timeout(45000) }`, and returns `{}` (no message id). It sets no idempotency key, adds no retry and lets errors through.
- Build the registry with **one** entry, keyed by the configured method. When disabled, the entry exists but no client or transport is built, so an override naming another method still fails, enabled or not.
- Build the client as `new PidgeyClient({ token, baseUrl, timeoutMs, application: 'kerghan/<version>' })`. Leave `maxRetries`, `retryAmbiguous` and `allowInsecureHttp` at their defaults. Rethrow a `CLIENT_CONFIGURATION` error as a boot error naming `KERGHAN_EMAIL_PIDGEY_URL` / `KERGHAN_EMAIL_PIDGEY_TOKEN`, with the library message and never the token.
- `mail.module.ts` is excluded from coverage, so put the registry and client construction in a testable file that receives the version as an argument. The module reads the version from `backend/package.json` with `readFileSync`, relative to `import.meta.url` (`../../package.json` from both `src/mail` and `dist/mail`).
- The boot log decides "enabled" from `config.enabled`, not from the transport, and states the method and host only (the URL's host for `pidgey`).
- In the send-failure log line, add `code`, `statusCode` and `possiblySent` when the error has them. Never log the error object, `body` or the token. `mail.service.ts` does not need to import `pidgey-client`.

## Files to Change
- `backend/src/mail/mail.method.ts` (or a new `pidgey-email.method.ts`) — `PidgeyEmailMethod`.
- `backend/src/mail/mail.methods.ts` (new) — registry and client construction.
- `backend/src/mail/mail.module.ts` — wiring, version, boot log.
- `backend/src/mail/mail.service.ts` — the extra log fields.
- `backend/src/mail/tests/` — specs with a mocked client (message fields, signal, no message id, errors passed through), single-entry registry, configuration-error rethrow without the token, log fields without token or body.

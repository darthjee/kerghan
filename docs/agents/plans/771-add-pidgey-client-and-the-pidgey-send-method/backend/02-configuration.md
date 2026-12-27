# Configuration

- Add `pidgey` to `MAIL_METHOD_NAMES`; `native` stays first, so it stays the default.
- `MailConfig` gains a `pidgey` entry (`{ url, token, timeoutMs }` or `null`). With `pidgey`, `transport` is `null` and `from` is `''`; with `native`, `pidgey` is `null`.
- Required settings depend on the method. `native`: `KERGHAN_EMAIL_HOST` and `KERGHAN_EMAIL_FROM`, as today. `pidgey`: `KERGHAN_EMAIL_PIDGEY_URL` and `KERGHAN_EMAIL_PIDGEY_TOKEN`, and no SMTP variable is read or validated.
- `KERGHAN_EMAIL_TIMEOUT_MS`: blank means 30000 for `pidgey` and 10000 for `native`. An invalid value still fails boot.
- Disabled email requires no `pidgey` setting.

## Files to Change
- `backend/src/mail/mail.tokens.ts` — the new method name.
- `backend/src/mail/mail.config.ts` — per-method required settings and defaults.
- `backend/src/mail/tests/mail.config.spec.ts` — required settings per method, timeout defaults, disabled with `pidgey`.
- `backend/src/mail/tests/support/mail-service-harness.ts` — the new `MailConfig` field in the fixtures.

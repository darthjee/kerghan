# Documentation

Describe the current state only, with no issue numbers (see `docs/agents/contributing.md`).

## Files to Change
- `docs/agents/modules/mail.md` — the `pidgey` method, per-method settings, timeouts, registry, logging and specs.
- `docs/agents/environment-variables/backend.md` — the two new variables, and the updated rows for `KERGHAN_EMAIL_HOST`, `_FROM`, `_TIMEOUT_MS` and `_METHOD`.
- `.env.dev.sample` — add the two variables blank, and leave `KERGHAN_EMAIL_TIMEOUT_MS` blank.
- `.claude/agents/security.md` — add Pidgey as a new outbound service in the surface summary (required by the definition of done).

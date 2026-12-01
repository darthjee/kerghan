# Integrations spec and docs
Add a spec showing the integrations `errorMessages` passes the new unavailable message through (the `FALLBACK` is not used) for an error without a known `code`. Update `docs/agents/architecture/frontend.md`'s `## API errors` `message` bullet: for `502`/`504` with no `error.message` the fallback is the fixed unavailable message, otherwise `statusText`, then `'Request failed'`.

## Files to Change
- `frontend/specs/assets/js/components/resources/accounts/pages/integrations/errorMessagesSpec.js` — pass-through case.
- `docs/agents/architecture/frontend.md` — `message` bullet under `## API errors`.

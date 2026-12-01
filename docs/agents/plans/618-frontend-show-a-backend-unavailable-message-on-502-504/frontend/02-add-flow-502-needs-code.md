# Add flow: GitHub 502 only with a code
In `AddErrorMessages.describe`, apply the `502` entry of `BY_STATUS` ("GitHub is unavailable or rate limited — try again later.") only when the error carries a `code` (the backend's `502` always does: `GITHUB_UNAVAILABLE` / `BAD_GATEWAY`). A `502` without a `code` falls through to `error.message`, i.e. the new unavailable text. `503` and the other statuses are unchanged.

Specs: a `502` with a `code` keeps the GitHub message; a `502` without a `code` gives the unavailable text; `503` unchanged.

## Files to Change
- `frontend/assets/js/components/resources/repositories/pages/repositories/addErrorMessages.js` — gate the `502` mapping on `error.code`.
- `frontend/specs/assets/js/components/resources/repositories/pages/repositories/addErrorMessagesSpec.js` — the three cases above.

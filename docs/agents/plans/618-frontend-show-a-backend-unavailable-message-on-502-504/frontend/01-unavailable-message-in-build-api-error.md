# Unavailable message in buildApiError
In `buildApiError`, add a named constant for the statuses (`502`, `504`) and the message `'Kerghan is temporarily unavailable. Please try again in a moment.'`. When `error.message` is falsy and the status is in that set, use the fixed message instead of `statusText` / `FALLBACK_ERROR_MESSAGE`. A non-empty `error.message` still wins; `retryAfter`, `retryAfterSeconds`, `code`, `details`, `meta` are computed as today. Update the JSDoc of `buildApiError`.

Specs: an empty `502` and an empty `504` give the message and keep `status`; an HTML (non-JSON) `502` gives the message; a `502` with `error.message` keeps it; a `504` with `Retry-After` keeps `retryAfter` and gets the message; an empty `500` and an empty `503` keep `statusText` / `'Request failed'`; `postJsonOnce` gives the message for an empty `502`. Update the two existing specs that assert `'Bad Gateway'`.

## Files to Change
- `frontend/assets/js/client/ApiClient.js` — constant, `buildApiError` logic and JSDoc.
- `frontend/specs/assets/js/client/ApiClientSpec.js` — update the two `'Bad Gateway'` specs and add the cases above.

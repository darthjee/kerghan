Follow-up of #613's scope discussion. Blocked on #617 (Tent `>= 1.4.0`).

## Problem

When the backend is down, Tent `1.3.0` answers every `.json` route with an **empty `200`**. `ApiClient.parseBody` turns the empty body into `{}` and `response.ok` is true, so the UI silently shows empty data as if the call had worked.

#617 moves Kerghan to a Tent that answers an empty `502` (backend unreachable) or `504` (backend timeout). `ApiClient` then throws an `ApiError`, but its message comes from `buildApiError` (`frontend/assets/js/client/ApiClient.js`): `data.error.message || response.statusText || 'Request failed'`. With an empty body, the user sees a raw `"Bad Gateway"` / `"Gateway Timeout"`, or `"Request failed"` where `statusText` is empty (HTTP/2).

## Proposal

- In `buildApiError`, when the status is `502` or `504` and the body carries no `error.message`, use a fixed, user-facing message (e.g. "Kerghan is temporarily unavailable. Please try again in a moment.") instead of `statusText` / the generic fallback.
- Keep `status` on the `ApiError` unchanged, so callers can still branch on it.
- No proxy change. The message is derived from the status code alone. The proxy-synthesized `app: "kerghan"` body from #613 only covers `/health.json` and `/ready.json`, which the UI does not call.
- A `503` keeps the current behaviour: the backend sends it with its own body (e.g. `/ready.json`, rate limits).

## Expected

- Any API call that gets an empty `502` or `504` surfaces the "temporarily unavailable" message in the existing error UIs (project, repository, integration and confirm-modal error paths).
- A `502`/`504` whose body carries `error.message` still shows that message.
- Other statuses are unaffected.

## Edge cases

- **Non-JSON `502`/`504` body** (e.g. an HTML page from a CDN or load balancer): `parseBody` already turns it into `{}`, so it gets the fixed message with no extra code. Cover it with a spec (not only the empty body).
- **Empty `error.message`**: the existing `||` fallback applies; the fixed message wins over `statusText` for `502`/`504`.
- **`502`/`504` with a non-empty `error.message`**: the body's message wins (even if a proxy wrote it).
- **`Retry-After` / `retryAfterSeconds` / `meta`** are still parsed on `502`/`504`; only the message changes. Add a spec showing a `504` with `Retry-After` keeps `retryAfter`.
- **Status set**: only `502` and `504`, defined as a named constant. `503` and `500` unchanged.
- **Read paths**: every backend call (reads included, as `POST .../show.json`, `mine.json`, etc.) goes through `ApiClient`, so `buildApiError` covers them all. `IssuesClient` reads GitHub directly and is out of scope.
- **Out of scope (possible follow-up)**: a network failure where `fetch` rejects with a `TypeError` (e.g. Tent itself down) never reaches `buildApiError`.

## Scope

**In scope**
- `buildApiError` in `frontend/assets/js/client/ApiClient.js`: fixed message for `502`/`504` when the body has no `error.message`; the message is pinned to "Kerghan is temporarily unavailable. Please try again in a moment."
- Jasmine specs for `ApiClient` (the ones listed under Testing plus the edge cases above).
- Update the `buildApiError` JSDoc, and any doc under `docs/` that describes `ApiClient` error handling, in the same PR.

**Out of scope**
- Any proxy/Tent change (owned by #617).
- Network failures where `fetch` rejects (`TypeError`) — possible follow-up.
- Retry, banner or toast UI; the message flows through the existing error UIs only.
- `503` / `500` behaviour, `IssuesClient` (talks to GitHub directly), and any change to `ApiError` itself (`status` is enough to branch on).

**Merge order**: the change is harmless without #617 (today's empty `200` never reaches it), so it can merge independently of #617.

## Backward compatibility

- **Existing specs**: `frontend/specs/assets/js/client/ApiClientSpec.js` (~lines 71–85) asserts `message: 'Bad Gateway'` for an empty `502` and for an HTML `502`; both must be updated to the new message.
- **Callers using `error.message || 'Request failed'`** (`RepositoriesController`, `ConfirmModalController`, integrations `errorMessages`) pick the new message up automatically. Cover the integrations path with a spec.
- **Collision in the repository Add flow**: `addErrorMessages.js` maps any `502` to "GitHub is unavailable or rate limited", which would also catch a proxy `502` with an empty body (backend down). Fix: apply the `502` entry only when the error carries a `code` (the backend's `502` always does: `GITHUB_UNAVAILABLE` / `BAD_GATEWAY`); without a `code` it falls through to `error.message`, i.e. the new unavailable text. `503` is unchanged. This adds `addErrorMessages.js` and its spec (`addErrorMessagesSpec.js`) to the scope.
- A backend `502`/`504` that carries `error.code`/`error.message` behaves as today.

## Performance & security

- **Security**: the message is a static string chosen by status code; no backend/proxy text is added. An HTML `502` body is discarded by `parseBody` and never rendered; a JSON `error.message` goes through the same rendering as every other API error (no `innerHTML`/`dangerouslySetInnerHTML` is used in `frontend/assets/js`). Hiding `statusText` leaks no more infrastructure detail than before. No credentials, sessions or cookies are involved.
- **Performance**: one status comparison in the error path; no extra request, retry or polling, no bundle impact. Do not add a retry: pollers (e.g. `AuthorizationRequestPoller`) swallow errors and only check `status === 404`, so they behave as before.

## Alternatives considered

- **Chosen — fixed message in `buildApiError`**: one place, every error UI inherits it, `status` stays available to callers.
- **Deferred — flag/subtype on `ApiError`** (e.g. `unavailable: true`): the upgrade path if more callers need to tell a proxy outage from a backend `502`; no caller needs it yet.
- **Deferred — global "backend unavailable" banner** via an event bus (like `LoginModalEvents`): better UX but a separate feature; candidate follow-up together with the `fetch` network-failure case.
- **Rejected — per-UI handling of `502`/`504`**: duplicates logic across the error UIs and new UIs would miss it.
- **Rejected — treating an empty `2xx` as an error on the client**: `204` and some `200` responses are legitimately empty, and #617 already fixes the cause at the proxy.

## Testing strategy

Jasmine specs, run through `docker-compose` (never on the host).

- `frontend/specs/assets/js/client/ApiClientSpec.js`:
  - empty `502` and empty `504` give the unavailable message and keep `status` (update the existing `'Bad Gateway'` assertion);
  - an HTML `502` gives the unavailable message (update the existing spec);
  - a `502` with `error.message` keeps its message;
  - a `504` with `Retry-After` keeps `retryAfter` and gets the unavailable message;
  - regressions: an empty `500` and an empty `503` keep `statusText` / `'Request failed'`;
  - `postJsonOnce` also gives the message for an empty `502`.
- `addErrorMessagesSpec.js`: a `502` with a `code` keeps the GitHub message; a `502` without a `code` gives the unavailable text; `503` unchanged.
- Integrations `errorMessages` spec: the new message passes through, `FALLBACK` is not used.
- Not planned: per-component/e2e specs (all consume `error.message`) and the `fetch` `TypeError` case (out of scope).

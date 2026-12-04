# Issue: Production frontend host: OAuth/GitHub App callback code and state would land in the shared-hosting access log

## Description

The production frontend host serves a copied Tent source tree (`index.php`, `lib/`, `.htaccess`) on shared Apache hosting, not the `darthjee/tent` image. Tent 1.4.0's safe access-log default (darthjee/tent#314) and the standalone work in #606 therefore don't reach it. Its access log uses the host's stock `combined` format: the full request line, query string included, plus the `Referer`. The hosting provider sets that format, and it can't be changed from `.htaccess`.

The OAuth App and GitHub App callbacks land on real paths of the frontend origin (`/integrations/oauth_app/callback` and `/integrations/github_app/callback`, built from `FRONTEND_BASE_URL` in `backend/src/integrations/types/shared/redirect-config.ts`). GitHub appends `?code=…&state=…`, and GitHub App installs may add `&installation_id=…&setup_action=…`.

Found while enhancing #606. Gate: this must be settled before the OAuth App or GitHub App integrations are enabled in production.

## Problem

Once those integrations are enabled in production, every callback's `code` and `state` will be written to the shared host's access log. That log is readable by the hosting account and the provider's root, and it rotates daily. This puts credential material at rest in a third-party-controlled log.

A read-only check on 2026-11-29 found no `code`, `state` or `token` parameters in the recent access or error logs, consistent with the integrations still being disabled in production.

Not affected:

- Password-reset tokens: they sit in the URL fragment (`/#/recover-password?token=…`) and are never sent to the server.
- The error log: the host's format has no `referer:` suffix, and the callback rule matches, so no unmatched-path line is written (#622 does not apply).
- The Render backend: the SPA sends `code`/`state` to it in the body of a `POST …/callback.json`, which is not logged.
- Subresource `Referer` leaks: the callback rule in `proxy/prod_configuration/rules/frontend.php` already serves `index.html` with `Referrer-Policy: no-referrer`, `Cache-Control: no-store` and the CSP. The SPA's requests made before `history.replaceState` therefore carry no `Referer`, and the values reach the log once per callback, in the request line only.

## Expected Behavior

- The residual risk is **accepted and documented**: the logged values can't be used on their own, and the docs say why.
- A regression test keeps the callback rule's protective headers in place, so the exposure stays bounded to one request-line entry per callback.
- Enabling either integration in production goes through a documented "Before enabling in production" check.

## Solution

### Decision: accept and document (option 4)

A logged value can't be used on its own:

- **OAuth App `code`**: redeeming it needs the app's `client_secret` and the flow's PKCE `code_verifier`. Both live only in the backend; the verifier is stored server-side in `integration_oauth_states`. The code is also single-use, expires in about 10 minutes and is redeemed right after the callback.
- **GitHub App `code`**: redeeming it needs the `client_secret`, which only the backend holds. This flow has no PKCE, because GitHub's installation page doesn't take PKCE parameters (see `modules/integrations/github-app/flow.md`). It is single-use and short-lived too.
- **`state`**: a server-side, single-use, per-user nonce, consumed on the callback. A replayed `state` is rejected. Error callbacks (`?error=access_denied&state=…`) log a `state` that is never redeemed and expires.
- **`installation_id` / `setup_action`**: identifiers, not credentials.

What remains: someone with access to the log could redeem a `code` only if they also had the `client_secret`, and only in the roughly 10-minute window before the backend redeems it. For the OAuth App they would also need the PKCE verifier.

### Changes

1. **Proxy regression test** (in `proxy/extension/tests/proxy/`, loading the canonical `proxy/prod_configuration/rules/frontend.php` through the existing `RuleLoader` support, like the other end-to-end tests). A `GET` to each callback path with a `?code=…&state=…` query serves `index.html` with `Referrer-Policy: no-referrer`, `Cache-Control: no-store` and the CSP. No test asserts this rule's headers today; `SetResponseHeadersMiddlewareTest` only covers the middleware generically.
2. **Accepted-risk entry** in `docs/agents/modules/integrations/security.md`. It records the exposure, the reasoning above and the properties that now carry it, which must not be weakened: the `client_secret` stays backend-only, PKCE stays on the OAuth App flow, `state` stays single-use and server-side, the callback is redeemed immediately, and the callback rule keeps `Referrer-Policy: no-referrer`.
3. **"Before enabling in production" note** in `docs/agents/modules/integrations/oauth-app/config-and-proxy.md` and `docs/agents/modules/integrations/github-app/config-and-proxy.md`. It links to the accepted-risk entry and lists a manual, read-only check after the first real callback: the host's access log should show `code`/`state` only on the callback request line and in no `Referer` field. It also mentions, as **optional hardening** that doesn't block enabling, asking the hosting provider for a custom `LogFormat` with no query string and no `Referer`.

The gate is documentation only, with no config guard: a backend boot-time check can't tell which host serves the frontend.

### Rejected alternatives

- **Backend-origin callback (option 2)**. All production traffic, API included, enters through the shared host's Tent proxy (`proxy/prod_configuration/rules/backend.php` forwards `.json` to Render). A backend-origin callback would need a new public entry point on Render that skips the proxy, and Render keeps its own HTTP request logs. The leak would just move to another third-party log, at the cost of changing both integration types, the app registrations, the frontend landings and the proxy topology.
- **Moving the frontend to a host running the `darthjee/tent` image (option 3)**. A hosting migration is far larger than this risk warrants. If it happens later for other reasons, the safe log default comes with it.

### Out of scope

The standalone image (#606 / #622), local dev, password-reset tokens, and any change to the callback flow, URLs, registrations or `FRONTEND_BASE_URL` semantics. Nothing here breaks backward compatibility.

### Review

Run the `security` agent's review on the plan and the change (as the original issue asked).

## Benefits

- Settles the production gate for enabling the OAuth App and GitHub App integrations, without a flow redesign or a hosting migration.
- Writes down the reasoning that makes the logged values harmless, and names the properties that must stay in place.
- A test keeps the `no-referrer` header on the callback landing, so the exposure stays at one request-line entry per callback.

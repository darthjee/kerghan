# Issue: Split auth.controller.auto-login.e2e-spec.ts (323 lines) and extract test support

## Description

`backend/src/auth/tests/auth.controller.auto-login.e2e-spec.ts` has **323 lines**, more than the backend ESLint `max-lines` limit of 300. It holds 25 `it` blocks plus about 50 lines of local helpers (`status`, `maxAgeOf`, `expectSessionCookiesCleared`, `expectLoggedOutResponse`, `cookieAttributes`, and the `ALWAYS_AUTHENTICATED` / `REGULAR_TTL_S` / `ACCESS_TTL_S` / `SESSION_COOKIES` constants). This is part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.

## Problem

- The file is over the 300-line limit, which makes it hard to read and review.
- `expectSessionCookiesCleared` is a copy of the helper already exported from `backend/src/auth/tests/support/session-requests.ts`.

## Solution

1. **Rebase on `main` first.** Sibling sub-issues of #653 may have added helpers already.
2. **Extract the shared helpers** into a new `backend/src/auth/tests/support/auto-login-e2e.ts`. It holds the status request builder (cookies plus an optional `X-Forwarded-For`), `maxAgeOf`, `cookieAttributes`, `expectLoggedOutResponse` and the constants above.
   - Drop the local `expectSessionCookiesCleared` and import it from `support/session-requests.ts` instead.
   - Reuse `support/auth-requests.ts` and `support/default-user-e2e.ts` as they are today.
3. **Split the spec by scenario group**, using the `auth.controller.<area>.e2e-spec.ts` naming:
   - `auth.controller.auto-login.e2e-spec.ts`: always-authenticated on, with no cookie from an allowed IP. Covers the response body, session creation, cookies and TTLs, cookie attributes matching `login.json`, never-cacheable, protected-endpoint usability, one session per client, the 401 on a protected endpoint, and logging in again after logout.
   - `auth.controller.auto-login-cookies.e2e-spec.ts`: always-authenticated on, with a refresh cookie that is unknown, belongs to a denied user, belongs to a pending user, or is valid (explicit login kept, expired access token).
   - `auth.controller.auto-login-gating.e2e-spec.ts`: requests from a disallowed IP (including a forged `X-Forwarded-For` hop and an allowed trusted hop), a configured allowlist, the default user on with always-authenticated off, and the feature off.
4. Only test code changes. The production code under test is not modified. Helpers stay in the auth module.

## Acceptance criteria

- No resulting spec or helper file is over 300 lines.
- The spec still has 25 `it` blocks in total, and every assertion is kept. Security-relevant assertions are neither dropped nor weakened: the cookie attributes and TTLs, never-cacheable, the IP allowlist and trusted-proxy hops, `admin_denied` revocation, and pending users never being logged in automatically.
- The local copy of `expectSessionCookiesCleared` is removed in favour of the shared one.
- Backend coverage does not drop.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).

## Benefits

- Each file stays within the line limit and covers one area of automatic login, so it is easier to review.
- Removes a duplicated helper.

# Issue: Split auth.controller.account.e2e-spec.ts (401 lines) and extract test support

## Description

`backend/src/auth/tests/auth.controller.account.e2e-spec.ts` has **401 lines**. Split it by concern into e2e specs of **300 lines or less** (the backend ESLint `max-lines` limit), and move the shared request code into `backend/src/auth/tests/support/`. Only test code changes.

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.

### Scope

- In scope: `auth.controller.account.e2e-spec.ts`, a new `backend/src/auth/tests/support/account-requests.ts`, and its entry in `docs/agents/modules/auth.md`.
- Out of scope: `auth.controller.csrf.e2e-spec.ts` and `auth.controller.default-user.e2e-spec.ts`, which build their own `PATCH /auth/account.json` requests. Both are under the limit, the CSRF builder has a different shape (fixed body, extra headers), and switching them would grow this PR and risk conflicts with the other #653 sub-issues. The PR description notes them as candidates for a later cleanup.
- The production code under test is not modified.

## Problem

At 401 lines the spec mixes five unrelated groups (basic `PATCH` edits and lockout, `githubHandle` edits, username/email conflicts, session revocation, and `POST /auth/account/mine.json`), so it is hard to read and review, and it exceeds the `max-lines` limit. The `PATCH /auth/account.json` request builder and the "5 wrong passwords" lockout loop are each written more than once.

## Expected Behavior

- No resulting spec or helper file is over 300 lines, and the trimmed `auth.controller.account.e2e-spec.ts` is at 300 lines or less.
- The number of **Jest test cases actually run** (each `it.each` row counts) is the same before and after. Compare `numTotalTests` from a `--json` e2e run filtered to `auth.controller.account`, and record both numbers in the PR.
- Every assertion is kept word for word, especially the security-relevant ones:
  - Lockout: 423 `LOCKED` after 5 failures even with the right password, and handle-only edits neither count toward the lockout nor are blocked by it.
  - Current-password check: a wrong password returns 400 and changes nothing, a missing or empty one returns 400 and changes nothing, and a mixed edit with a wrong password stores no handle.
  - No information leak: saving a handle another user holds reveals nothing, and a taken username or email answers 409 with only the code.
  - Session revocation: a password change keeps the cookie's session and revokes the caller's others, a body-carried `refreshToken` is ignored, a foreign, unknown or missing cookie revokes all of the caller's sessions and nobody else's, and nothing is revoked on a username-only change or a failed validation.
  - `X-Skip-Cache: true` on both endpoints, and 401 for unauthenticated requests and for a deleted session user.
- Test names in reports stay the same: each file keeps the `describe('AuthController (e2e)') > describe('<endpoint>')` nesting.
- Backend coverage does not drop. Lint, unit, e2e and db specs pass, all run through `docker-compose` (never on the host).

## Solution

### Split

Follow the `auth.controller.<area>.e2e-spec.ts` precedent and keep the `account` prefix:

| File | Content (current lines) | Approx. size |
| --- | --- | --- |
| `auth.controller.account.e2e-spec.ts` (kept, trimmed) | `PATCH /auth/account.json` basics: unauthenticated, right password (body + `X-Skip-Cache`), status unchanged, wrong/missing/empty current password, taken username/email (409), lockout after 5 failures (11–83, 202–233, 342–362) | ~140 |
| `auth.controller.account-github-handle.e2e-spec.ts` | the `githubHandle` block (84–200) | ~125 |
| `auth.controller.account-sessions.e2e-spec.ts` | the `session revocation` block (234–340) | ~115 |
| `auth.controller.account-mine.e2e-spec.ts` | `POST /auth/account/mine.json` (364–401) | ~45 |

Each file calls `useTestApp()` itself. It builds a fresh app and repositories per test, so the split adds no shared state.

### Shared helpers

New `backend/src/auth/tests/support/account-requests.ts`, mirroring `support/session-requests.ts`:

- `patchAccountRequest(app, cookie, body)`: returns the un-awaited `request.Test` for `PATCH /auth/account.json` with the cookie(s) set. It replaces the local `patchAccount` closure.
- `exhaustAccountAttempts(app, cookie, times = 5)`: sends `times` wrong-current-password edits, each with `.expect(400)`. It replaces the lockout loop repeated in the basics spec (423 lockout) and the github-handle spec (handle-only edits succeed while locked out). Each caller still asserts the 423 itself.

Kept local:

- `refreshTokenOf` and `isRevoked` stay in `auth.controller.account-sessions.e2e-spec.ts`, the only file that uses them.
- `ACCOUNT_MESSAGE` and any other constant used by a single file stays in that file.

Rules:

- Reuse the existing helpers as they are: `loginCookie`, `loginAs`, `registerUser`, `useTestApp`, `refreshCookieFor`, `refreshTokenOf`, `expectErrorBody` and `expectValidationErrorBody`.
- Rebase on `main` first, since other #653 sub-issues may have added helpers.
- Helpers stay module-local. Existing root-level `*.test-support.ts` files are not moved.
- Add `account-requests.ts` to the helper list in `docs/agents/modules/auth.md`, next to `session-requests.ts`.

### Edge cases

- Keep the 15000 ms timeouts on both lockout tests, because bcrypt over 6 or 7 requests is slow.
- Move the `it.each` tables as they are, with the same rows and title templates. Don't merge or re-parametrize them.

## Benefits

- Each concern of the account endpoints can be read and reviewed on its own, and the files meet the `max-lines` limit.
- A single `PATCH /auth/account.json` request builder and lockout helper, ready for later reuse by the CSRF and default-user specs.

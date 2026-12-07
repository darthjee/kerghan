# Backend Plan: Split admin.service.spec.ts (595 lines) and extract test support

Main plan: [plan.md](plan.md)

## Overview
`backend/src/auth/tests/admin.service.spec.ts` (595 lines) becomes five specs, each 300 lines or less, sharing one harness in `auth/tests/support/`. This follows the same pattern as the `AuthService` split (`support/auth-service-harness.ts` plus `auth.service.<method>.spec.ts`). Only test code and docs change; `admin.service.ts` is not touched.

## Context
- The spec today has one top-level `beforeEach` that builds six collaborator mocks: `userRepository` (`find`/`findOneBy`/`update`), `authService.assertAvailableForUpdate`, `passwordResetService.issueToken`, `mailService.sendEmailTemplate`, `userUpdateService.applyUserUpdate` and `tokenService.revokeUserTokens`. It also has a local `buildService(defaultUserService)` that wires them plus `asDefaultUserService(...)` into `new AdminService(...)`.
- Top-level groups, with their current line ranges: `searchUsers` (64-113), `generateRecoveryLink` (115-145), `sendRecoveryEmail` (147-214), `editUser` (216-366), `approve / deny` (368-496, with a local stateful `seed()` repo and `expectUnprocessable()`), "when the target is the default user (feature enabled)" (498-575) and "when the feature is disabled" (577-594).
- `support/default-user-service-double.ts` already provides `defaultUserServiceDouble`, `asDefaultUserService` and `expectDefaultUserManaged`; reuse them.
- ESLint turns `max-lines` off for `*.spec.ts` but warns above 300 for `tests/support/*.ts`. The 300-line limit for specs is therefore checked with `wc -l`, as the issue requires.

## Steps

- [01 — Extract the AdminService spec harness](backend/01-extract-harness.md)
- [02 — Split the AdminService spec by concern](backend/02-split-spec.md)
- [03 — Update the auth docs](backend/03-update-docs.md)

## CI Checks
- `backend`: `docker-compose run --rm kerghan_tests yarn lint` (CI job: backend lint)
- `backend`: `docker-compose run --rm kerghan_tests yarn coverage` (CI job: `backend_tests`)
- `backend`: `docker-compose run --rm kerghan_db_tests` (`make db-tests`), as a sanity check: no db spec is touched.

## Notes
- **Test count must match.** Before splitting, record the count with `docker-compose run --rm kerghan_tests yarn test src/auth/tests/admin.service` (or `grep -cE "^\s*it(\.each)?\("`); after the split, run the same command over `admin.service.*.spec.ts` and compare. State both numbers in the PR. No case is expected to merge, so the counts should be identical.
- Keep every assertion verbatim, especially the security-relevant ones: token revocation on password changes (only after `applyUserUpdate`, none on username/email-only changes or on conflict), the guarded `{ id, status: pending }` write, the concurrent-deny 422, `CANNOT_DENY_SELF`, `DEFAULT_USER_MANAGED` taking precedence over 422, and "no token / no email" on rejected recovery paths.
- Rebase on `main` before starting; sibling #653 sub-issues may add helpers in `auth/tests/support/`.

# Backend Plan: Split password-reset.service.spec.ts (492 lines) and extract test support

Main plan: [plan.md](plan.md)

## Overview
The single `PasswordResetService` spec covers four concerns: `recover`, `issueToken`, `resetPassword`, and default-user behaviour. It builds every collaborator in one top-level `beforeEach`. Extract that setup into a harness, then move each concern into its own `password-reset.service.<concern>.spec.ts`, keeping all 38 tests and every assertion word for word.

## Context
Part of Epic #653. Sibling sub-issues (#656–#659) already split the `auth.service` and `admin.service` specs and added `support/auth-service-harness.ts` and `support/admin-service-harness.ts`. The new harness follows their shape (an interface of doubles + service, a `buildService()` rebuild hook, and JSDoc on every export). Only test code changes. `backend/src/auth/password-reset.service.ts` is not touched.

## Steps

- [01 — Add the PasswordResetService harness](backend/01-add-harness.md)
- [02 — Split the spec into four concern files](backend/02-split-spec.md)
- [03 — Document the harness and verify](backend/03-document-and-verify.md)

## CI Checks
- `backend`: `docker-compose run --rm kerghan_tests yarn lint` (backend ESLint, including `max-lines` 300)
- `backend`: `docker-compose run --rm kerghan_tests yarn test` (unit specs, with coverage)
- `backend`: `make db-tests` / `docker-compose run --rm kerghan_db_tests` (db specs; they should be unaffected, but the issue requires them to pass)

## Notes
- Rebase on `main` first. A sibling may already have added a reusable logger/config double, and if so, reuse it.
- The test count must stay at 38: recover 12, issueToken 10, resetPassword 9, default-user 7 (default user enabled: 6, feature disabled: 1). Compare `grep -c "it("` before and after.
- Keep security-relevant assertions unchanged: the plaintext token is never persisted, the uniform `Invalid or expired token` error (unknown, used/replay, expired, denied user), a denied or unknown email resolves silently, and a default-user token gets a 409.
- Run every command through `docker-compose`, never on the host.

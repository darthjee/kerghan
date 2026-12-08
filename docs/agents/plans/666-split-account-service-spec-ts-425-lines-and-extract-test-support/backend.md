# Backend Plan: Split account.service.spec.ts (425 lines) and extract test support

Main plan: [plan.md](plan.md)

## Overview
`backend/src/auth/tests/account.service.spec.ts` (425 lines) has more than the 300 lines allowed by the backend `max-lines` rule. All of its tests sit under `describe('updateAccount')`. Its setup (user fixture, mocks, `buildService`) is duplicated almost line for line in `account.service.github-handle.spec.ts` (237 lines). This plan extracts that setup into a harness, splits the spec into three scenario files and migrates the github-handle spec to the harness. Production code stays untouched.

## Context
- Part of Epic #653. Sibling issues (#661–#665) used the same pattern: `tests/support/<name>.ts` helpers and `<subject>.<concern>.spec.ts` file names.
- The existing helper `auth/tests/support/default-user-service-double.ts` (`defaultUserServiceDouble`, `asDefaultUserService`, `expectDefaultUserManaged`) is reused as is.
- Baseline test count: run `docker-compose run --rm kerghan_tests yarn jest src/auth/tests/account.service --verbose` on `main` before you start, and record the number of tests. `it.each` expands to 3 tests in the default-user block, so count executed tests, not `it(` lines.

## Steps

- [01 — Add the AccountService harness](backend/01-add-account-service-harness.md)
- [02 — Split account.service.spec.ts into three scenario specs](backend/02-split-account-service-spec.md)
- [03 — Migrate the github-handle spec and document the harness](backend/03-migrate-github-handle-spec-and-document.md)

## CI Checks
- `backend`: `docker-compose run --rm kerghan_tests yarn lint`
- `backend`: `docker-compose run --rm kerghan_tests yarn test --coverage`, which runs both the `*.spec.ts` and `*.e2e-spec.ts` tiers
- `backend`: `docker-compose run --rm kerghan_db_tests`, which runs the `yarn test:db` tier. None of the files in this plan are db specs, but the issue requires the tier to stay green.

## Notes
- Never run `yarn`/`node` on the host: always go through `docker-compose`.
- The test count after the change must equal the baseline: the specs from `account.service.spec.ts` across the three new files, and the github-handle spec with the same count as before. If a duplicated case is merged, call it out in the PR.
- No assertion may be dropped or weakened. In particular, keep the session-revocation assertions (including the "revokes only after the new password is saved" ordering check), the abuse-guard `registerFailure`/`reset` assertions, the lockout (423) assertions and every default-user (409) assertion.
- The github-handle fixture sets `githubHandle: null` and the main spec does not. The harness fixture should set `githubHandle: null`, and the main spec's expectations (`githubHandle: null` in returned summaries) must still pass. If a test depends on the field being absent, let the harness accept fixture overrides instead of changing the assertion.
- Rebase on `main` first: a sibling sub-issue of #653 may already have added a similar helper. Reuse it if so.

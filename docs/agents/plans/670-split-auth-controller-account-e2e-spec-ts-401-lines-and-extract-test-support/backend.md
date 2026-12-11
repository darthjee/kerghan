# Backend Plan: Split auth.controller.account.e2e-spec.ts (401 lines) and extract test support

Main plan: [plan.md](plan.md)

## Overview

Split `backend/src/auth/tests/auth.controller.account.e2e-spec.ts` (401 lines) by concern into four e2e specs, each 300 lines or less. Extract the request builder and the lockout loop into `backend/src/auth/tests/support/account-requests.ts`, and document it in `docs/agents/modules/auth.md`. Production code is not touched. `auth.controller.csrf.e2e-spec.ts` and `auth.controller.default-user.e2e-spec.ts` stay as they are (out of scope).

## Context

Part of Epic #653. The sibling #669 is the precedent: it split `auth.controller.refresh-logout.e2e-spec.ts` and added `support/session-requests.ts` plus an entry in `docs/agents/modules/auth.md`. Both `*.spec.ts` and `*.e2e-spec.ts` run under `jest.config.ts` (`yarn test`). `*.db-spec.ts` runs under `jest.db.config.ts` (`yarn test:db`).

## Steps

- [01 — Record the baseline and add the account request helpers](backend/01-add-account-request-helpers.md)
- [02 — Split the spec by concern](backend/02-split-account-spec.md)
- [03 — Verify the test count, lint and coverage](backend/03-verify.md)

## CI Checks

- `backend`: `docker-compose run --rm kerghan_tests yarn lint` and `docker-compose run --rm kerghan_tests yarn coverage` (CI job: `backend_tests`)
- `backend`: `docker-compose run --rm kerghan_db_tests` (`make db-tests`; CI step: `DB tests`). It's untouched by this change but listed in the acceptance criteria.

## Notes

- Never run `yarn`/`jest` on the host. Everything goes through `docker-compose`.
- Rebase on `main` first, since other #653 sub-issues may have added helpers to `backend/src/auth/tests/support/`. Reuse them instead of duplicating.
- Line ranges below refer to the spec as of `main` at commit `ed701ca`.
- The PR description must record the `numTotalTests` before and after, and name the CSRF and default-user specs as candidates for a later cleanup.

# Backend Plan: Split auth.controller.auto-login.e2e-spec.ts (323 lines) and extract test support

Main plan: [plan.md](plan.md)

## Overview

`backend/src/auth/tests/auth.controller.auto-login.e2e-spec.ts` (323 lines, 23 `it` blocks) goes over the 300-line ESLint `max-lines` limit. Its helpers move into a module-local support file, and the spec is split into three `auth.controller.auto-login*.e2e-spec.ts` files.

## Context

- Part of Epic #653. Rebase on `main` first, because sibling sub-issues may have added helpers to `backend/src/auth/tests/support/`.
- The spec's local `expectSessionCookiesCleared` is identical to the one exported from `support/session-requests.ts`.
- The local `status(app, cookies?, forwardedFor?)` differs from `statusRequest(app, refreshToken?)` in `support/session-requests.ts`: it takes a raw cookie list and an optional `X-Forwarded-For`. Keep it as its own helper. Do not widen `statusRequest`.
- The always-authenticated setup (`useDefaultUserApp` with `ALWAYS_AUTHENTICATED`, `ProtectedTestController` and a seeded `darthjee`) is shared by the "always-on" groups, which end up in all three files. Extract it so it is not copied.

## Steps

- [01 — Extract auto-login test support](backend/01-extract-auto-login-support.md)
- [02 — Split the spec into three files](backend/02-split-spec.md)
- [03 — Verify counts, lint and suites](backend/03-verify.md)

## CI Checks

- `backend`: `docker-compose run --rm kerghan_tests yarn lint` (CI job: `backend_checks`, or the equivalent lint job)
- `backend`: `docker-compose run --rm kerghan_tests yarn test` / `yarn coverage` (CI job: `backend_tests`)
- `backend`: `docker-compose run --rm kerghan_db_tests` (`make db-tests`)

## Notes

- Production code is not modified.
- `auto-login-e2e.ts` is specific to auto-login and is not meant for other specs, so it needs no entry in `docs/agents/architecture/backend/testing.md`. If it does get documented, use `docs/agents/modules/auth.md`.
- The PR description must state the `it` count before and after (23 → 23).

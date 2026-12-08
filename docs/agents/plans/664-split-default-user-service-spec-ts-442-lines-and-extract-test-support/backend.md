# Backend Plan: Split default-user.service.spec.ts (442 lines) and extract test support

Main plan: [plan.md](plan.md)

## Overview
Split `backend/src/auth/tests/default-user.service.spec.ts` into `default-user.service.<concern>.spec.ts` files that follow its existing top-level `describe` blocks. Extract the setup they share into one harness under `auth/tests/support/`. Production code is not modified.

## Context
- The spec has 442 lines, which is over the 300-line `max-lines` limit. It is part of Epic #653.
- Today it has 35 `it` blocks: 34 plain `it` plus one `it.each` over 3 disallowed IPs, so 37 test cases. The split must keep the same blocks and every assertion.
- The current shared setup is the `PASSWORD` and `ENABLED_SETTINGS` constants, `duplicateEntryError()`, and the closure variables `userRepo`, `tokenService` and `logger`, reset in `beforeEach`. It also has `buildService(overrides)` and `seedUser(attrs)`.
- `support/default-user-service-double.ts` is a stand-in **for** `DefaultUserService`, used by other services' specs. It is unrelated to this harness and stays untouched.
- Precedent for the harness shape: `support/password-reset-service-harness.ts` and `support/auth-service-harness.ts`.

## Steps

- [01 — Extract the DefaultUserService harness](backend/01-extract-harness.md)
- [02 — Split the spec by concern](backend/02-split-spec.md)
- [03 — Verify counts, lint and tests](backend/03-verify.md)

## CI Checks
- `backend`: `docker-compose run --rm kerghan_tests yarn lint` and `docker-compose run --rm kerghan_tests yarn test`. These match the CircleCI `test` workflow's backend lint and unit jobs. The db specs (`backend_db_tests`) are not affected but must stay green.

## Notes
- Keep `bootedService()` local to the auto-login spec, because only that spec uses it.
- Keep the `assertNotDefaultUser` test's synchronous `try/catch` with `expect.assertions(3)` and its `getStatus()` check. Do not swap it for the async `expectDefaultUserManaged` helper from `default-user-service-double.ts`, because that helper does not assert the status and would weaken the test.
- No doc update is expected: the harness is specific to this one service. If it ends up reused elsewhere, add a line to `docs/agents/architecture/backend/testing.md`.

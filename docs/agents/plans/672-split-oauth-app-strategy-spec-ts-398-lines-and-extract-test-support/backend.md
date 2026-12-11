# Backend Plan: Split oauth-app.strategy.spec.ts (398 lines) and extract test support

Main plan: [plan.md](plan.md)

## Overview
Bring `oauth-app.strategy.spec.ts` under the 300-line `max-lines` limit. Split it into four specs by method under test. Extract its local setup into `tests/support/oauth-app-strategy-harness.ts` with a `useOauthAppStrategy` shared behavior. Make the shared `rejection()` generic, so the spec stops carrying its own copy.

## Context
- The spec has about 100 lines of local setup (`build()`/`Built`, `codePayload()`, `view()`, `rejection()`, and constants). It has an `afterEach` that asserts no logger call contains `CANARYcanary`. The tests are grouped as: top-level checks, `validate`, `test`, `parseSecretPayload`, `describeMetadata`, the masking check, and `onDelete`. It uses `it.each` in nine places, so count tests with Jest, not by counting `it(` in the source.
- Exports to reuse:
  - `CLIENT_ID`, `CANARY_CLIENT_SECRET`, `ENABLED` from `support/oauth-app-flow-harness.ts` (same values and shape as the spec's local ones)
  - `CANARY_CODE` and `CANARY_VERIFIER` from `support/github-client-harness.ts`
  - `CANARY_FRAGMENT` (`'CANARYcanary'`) from `support/integrations-harness.ts`
  - `rejection()` from `support/github-app-flow-helpers.ts`, currently typed `Promise<HttpException>` with 15 callers
- `useOauthAppFlow` in `support/oauth-app-flow-harness.ts` is the model for the new shared behavior, with the same `(assign, current)` signature.
- Out of scope: `pat.strategy.spec.ts` (a sibling issue). Do not generalize the new harness for it.

## Steps

- [01 — Record the baseline and add the strategy harness](backend/01-baseline-and-harness.md)
- [02 — Split the spec by method](backend/02-split-spec.md)
- [03 — Verify counts, sizes, lint and coverage](backend/03-verify.md)

## CI Checks
- `backend`: `docker-compose run --rm kerghan_tests yarn lint` (CI job: `backend_checks`)
- `backend`: `docker-compose run --rm kerghan_tests yarn test` (CI job: `backend_tests`)
- `backend`: `docker-compose run --rm kerghan_tests yarn test:db` (CI job: `backend_db_tests`). Expected to be unaffected, but run it because `rejection()` is shared.

## Notes
- Never run `yarn`/`jest` on the host. Always use `docker-compose`.
- Production code under `backend/src/integrations/types/oauth-app/` must not change.
- Widening `rejection()` must not change its runtime behavior. Its default type parameter keeps the current return type for existing callers.
- The new harness is used only by the split strategy specs, so no docs entry is needed.

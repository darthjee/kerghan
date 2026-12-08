# Backend Plan: Split oauth-app-flow.service.spec.ts (414 lines) and extract test support

Main plan: [plan.md](plan.md)

## Overview

`backend/src/integrations/tests/oauth-app-flow.service.spec.ts` is 414 lines:

- lines 1–130 hold local setup: imports, constants, `ENABLED`, `FlowHarness`/`buildFlow`, `rejection`, `expectHttp`, `startState` and `connect`;
- lines 132–145 hold one `describe('OauthAppFlowService')`, with a `beforeEach` (`h = buildFlow()`) and an `afterEach` that checks for leaks: no `CANARY_FRAGMENT` in any logger call or in `h.repo.rows[*].metadata`;
- `describe('start')` has 7 tests (lines ~146–229);
- `describe('callback')` has 15 tests (lines ~231–413).

The work: move the setup into `tests/support/`, then split the spec by method. The production code is not touched.

## Context

- Part of Epic #653. Precedents: #667 (`support/oauth-app-e2e.ts`, `oauth-app.controller.<area>.e2e-spec.ts`) and `support/github-app-flow-helpers.ts`.
- `support/github-app-flow-helpers.ts` already exports values identical to the local ones: `OWNER` (1), `INTRUDER` (2), `CANARY_CODE` (`'CANARYcanaryCODE0123'`), `MISSING_UUID` (same uuid), `rejection` and `expectHttp` (same body: status, optional code and the `CANARY_FRAGMENT` check). Import these instead of redefining them. Its `startState`/`connect` are typed to `GithubAppHarness`, so they are not reused.
- `support/oauth-app-e2e.ts` exports `CANARY_NEW_TOKEN` with the same value as the local one. Reuse it, or move it into the new helper and re-export it from there. Only one definition may remain.
- Rebase on `main` first: sibling sub-issues of #653 may have added helpers.

## Implementation Steps

### Step 1 — Extract `support/oauth-app-flow-harness.ts`

Create `backend/src/integrations/tests/support/oauth-app-flow-harness.ts`, at 300 lines or less, with JSDoc like the other support files. It exports:

- `CLIENT_ID`, `CANARY_CLIENT_SECRET`, `CALLBACK_URL` and `ENABLED: OauthAppConfig`;
- `interface FlowHarness extends IntegrationsHarness { flow; states }` and `buildFlow(config = ENABLED, maxPerUser?)`. The wiring stays identical: `buildIntegrationsHarness({ maxPerUser, maxAttempts: 3 })`, revocation, code exchange, strategy, in-memory state repo and `OauthStateService`;
- `startState(h, body, userId = OWNER)` and `connect(h, label = 'Work')`, typed to `FlowHarness`;
- `useOauthAppFlow(): () => FlowHarness`, a shared behavior that registers the `beforeEach` (build `h`) and the identical `afterEach` leak checks. It returns a getter, or use another pattern already found in `tests/support/` (e.g. a mutable context object, like `useOauthAppLeakChecks`).

Re-export or import `OWNER`, `INTRUDER`, `CANARY_CODE`, `MISSING_UUID`, `rejection` and `expectHttp` from `github-app-flow-helpers.ts` rather than redefining them.

Document the new helper with one entry in `docs/agents/modules/integrations.md`, next to the `support/oauth-app-e2e.ts` entry (line ~63), and say which shared helpers it reuses.

### Step 2 — Split the spec by method and remove the original

- `oauth-app-flow.service.start.spec.ts`: `describe('OauthAppFlowService')` → `describe('start')`, with the 7 `start` tests moved verbatim (about 100 lines).
- `oauth-app-flow.service.callback.spec.ts`: `describe('OauthAppFlowService')` → `describe('callback')`, with the 15 `callback` tests moved verbatim (about 215 lines). If it ends up over 300 lines, split it by scenario group instead: `callback.success` (create/replace/revoke-same-token + lacks-repo), `callback.state` (disabled, replay, other user's state, parallel callbacks, target deleted) and `callback.guards` (cool-off, label, cap).
- Each file calls the shared `beforeEach`/`afterEach` hook, so every test still runs the leak checks against `h`. The local `disabled`/`capped` harnesses keep exactly their current coverage: don't add or drop leak checks on them.
- Each file keeps only the imports it uses (`createHash` for start; `Secret`, `oauthExchangeResponse`, `githubUserResponse`, `CANARY_CLASSIC`, `ErrorCodes` where used).
- Delete `oauth-app-flow.service.spec.ts`.
- Verify: `grep -c "it(" `, summed across the new files, gives 22, and every `expect` line from the original is present.

## Files to Change

- `backend/src/integrations/tests/support/oauth-app-flow-harness.ts` — new: flow harness, constants, `startState`/`connect` and the shared leak-check hooks.
- `backend/src/integrations/tests/oauth-app-flow.service.start.spec.ts` — new: the 7 `start` tests.
- `backend/src/integrations/tests/oauth-app-flow.service.callback.spec.ts` — new: the 15 `callback` tests (or 2–3 `callback.<group>` files if it goes over 300 lines).
- `backend/src/integrations/tests/oauth-app-flow.service.spec.ts` — deleted.
- `docs/agents/modules/integrations.md` — document `support/oauth-app-flow-harness.ts`.

## CI Checks

- `backend/`: `docker-compose run --rm kerghan_tests yarn lint` and `docker-compose run --rm kerghan_tests yarn coverage` (CI jobs: `backend_checks`, `backend_tests`). Coverage must not drop.
- `backend/`: `docker-compose run --rm kerghan_db_tests` (`make db-tests`), to confirm the db specs are unaffected.

## Notes

- Never run `yarn`/`node` on the host. Use `docker-compose` only.
- Keep every security assertion: the canary/`CANARY_FRAGMENT` leak checks (logs, exceptions, row metadata), the `secretHint`, state replay and ownership checks, the revocation of new tokens, and the cool-off/label/cap guards.
- No tests are merged into shared behaviors, so the count stays at 22. If one is merged anyway, the PR must say so.

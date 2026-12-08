# Issue: Split oauth-app-flow.service.spec.ts (414 lines) and extract test support

## Description

`backend/src/integrations/tests/oauth-app-flow.service.spec.ts` has **414 lines** (22 `it` blocks: 7 under `start`, 15 under `callback`), which makes it hard to read, review and maintain. Shrink it to files of **300 lines or less** (the backend ESLint `max-lines` limit for source files).

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.

## Problem

About 130 lines of the file are local setup: constants (`OWNER`, `INTRUDER`, `CLIENT_ID`, canaries, `CALLBACK_URL`, `MISSING_UUID`, the `ENABLED` config), the `FlowHarness` type with `buildFlow`, and the helpers `rejection`, `expectHttp`, `startState` and `connect`. The `start` and `callback` groups then share one long `describe` with common `beforeEach`/`afterEach` leak checks. Several of these helpers already exist in `support/github-app-flow-helpers.ts` (`OWNER`, `INTRUDER`, `CANARY_CODE`, `MISSING_UUID`, `rejection`, `expectHttp`).

## Expected Behavior

- No resulting spec or helper file is over 300 lines, and the original `oauth-app-flow.service.spec.ts` is gone or at 300 lines or less.
- The number of tests (`it` blocks) covering the subject stays at 22. The only exception is a duplicated case merged into a shared behavior, which the PR must call out.
- Every assertion is kept. In particular, security-relevant assertions (credential masking/`secretHint`, canary leak checks in logs, errors and row metadata, state replay/ownership, revocation of new tokens, cool-off and cap guards) are neither dropped nor weakened.
- The shared `afterEach` leak checks (no `CANARY_FRAGMENT` in logged calls or row metadata) still run for every test in every resulting file.
- Backend coverage does not drop.
- If a new helper is meant for other specs to reuse, it is documented in `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/integrations.md`.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).

## Solution

- **Split by method**, using the existing naming `<subject>.<concern>.spec.ts` (precedents: `auth/tests/authorization-request.service.<method>.spec.ts`, `oauth-app.controller.<area>.e2e-spec.ts`). Suggested: `oauth-app-flow.service.start.spec.ts` (7 tests) and `oauth-app-flow.service.callback.spec.ts` (15 tests). If callback is still over 300 lines, split it further by scenario group (e.g. happy path/replace vs. state and race guards vs. cool-off/label/cap guards).
- **Extract shared code** into `backend/src/integrations/tests/support/`, e.g. `support/oauth-app-flow-harness.ts` holding the `ENABLED` config and oauth-app constants, `FlowHarness`/`buildFlow`, `startState`, `connect` and a reusable leak-check hook (`afterEach`) that every split file registers.
- **Reuse before adding**: import `OWNER`, `INTRUDER`, `CANARY_CODE`, `MISSING_UUID`, `rejection` and `expectHttp` from `support/github-app-flow-helpers.ts` (and `CANARY_NEW_TOKEN` from `support/oauth-app-e2e.ts` if suitable) instead of redefining them. `startState`/`connect` there are typed to `GithubAppHarness`, so they are not reused as-is.
- Helpers stay module-local. Move one to `backend/src/core/tests/support/` only if this change actually needs it in two modules. New helpers must themselves stay at 300 lines or less. Existing root-level `*.test-support.ts` files are not moved.
- Rebase on `main` first: sibling sub-issues of #653 may have added helpers already.
- Only test code changes. The production code under test is not modified.

## Benefits

Smaller, single-concern spec files that are easier to review, plus one shared oauth-app flow harness that reuses the existing GitHub App flow helpers instead of duplicating them.

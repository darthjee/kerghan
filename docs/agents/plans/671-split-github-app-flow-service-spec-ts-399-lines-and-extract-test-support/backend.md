# Backend Plan: Split github-app-flow.service.spec.ts (399 lines) and extract test support

Main plan: [plan.md](plan.md)

## Overview

Split `backend/src/integrations/tests/github-app-flow.service.spec.ts` (399 lines) into three spec files of 300 lines or less, following the #668 precedent (`oauth-app-flow.service.<method>.spec.ts` + `useOauthAppFlow`). Shared code goes into the existing `support/github-app-flow-helpers.ts`. Production code is not touched.

## Context

- The spec has three top-level groups under `describe('GithubAppFlowService')`: `start` (~85 lines), `callback` (~260 lines, with nested `ownership`, `state` and `error mapping`), and `pickInstallation` (1 test).
- A top-level `afterEach` asserts that no `CANARY_FRAGMENT` reached a logger call (`inspect`, depth 10), a stored row's `metadata` or `secretHint`, or a `github_app` state row. It is security-relevant and must run in every new file.
- Local helpers: `const INSTALL = { installationId: 12345678, setupAction: 'install' as const }` and `failures(userId = OWNER)`, a closure over `h` reading `h.guard.state.get(userId)?.failedAttempts ?? 0`.
- `support/github-app-flow-helpers.ts` is 106 lines and already imports `GithubAppHarness` as a type. `support/github-app-harness.ts` does not import the helpers, so a value import of `buildGithubAppHarness` creates no cycle. The helpers are also imported by `github-app-selection.service.spec.ts`, `github-app.controller.happy-path.e2e-spec.ts`, the two `oauth-app-flow.service.*` specs, `support/github-app-e2e.ts` and `support/oauth-app-flow-harness.ts`. The new exports must not register hooks at import time; only calling `useGithubAppFlow` does.
- Unifying `useGithubAppFlow` with `useOauthAppFlow` is out of scope: that is #706.

## Steps

- [01 — Capture the baseline and add the shared helpers](backend/01-baseline-and-helpers.md)
- [02 — Split the spec into three files](backend/02-split-spec.md)
- [03 — Document the shared helpers](backend/03-docs.md)

## CI Checks

- `backend/`: `docker-compose run --rm kerghan_tests yarn lint` (CI job: `backend_checks`)
- `backend/`: `docker-compose run --rm kerghan_tests yarn coverage` (CI job: `backend_tests`)
- `backend/`: `docker-compose run --rm kerghan_db_tests` (db specs; unaffected but must still pass)

Never run `yarn`/`node` on the host.

## Notes

- The test count must be identical before and after. `it.each` rows count as tests, so the tables move whole. No duplicate is merged, so the PR has nothing to call out on that point.
- Keep the `describe` names (`GithubAppFlowService` > `start` / `callback` / `ownership` / `state` / `error mapping` / `pickInstallation`) so that full test names are unchanged.
- Cases that build their own harness (`capped`, `disabled`) stay outside the `afterEach` leak check, exactly as today.

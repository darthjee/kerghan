# Issue: Split github-app-flow.service.spec.ts (399 lines) and extract test support

## Description

`backend/src/integrations/tests/github-app-flow.service.spec.ts` has **399 lines**, which makes it hard to read, review and maintain. Shrink it to files of **300 lines or less** (the backend ESLint `max-lines` limit for source files) by:

- **Splitting the spec by concern**: one file per method, endpoint or scenario group, using the existing naming `<subject>.<concern>.spec.ts` / `<subject>.<concern>.e2e-spec.ts` / `<subject>.<concern>.db-spec.ts` (precedents: `auth/tests/authorization-request.service.<method>.spec.ts`, `auth/tests/auth.controller.<area>.e2e-spec.ts`).
- **Extracting shared code** into `backend/src/integrations/tests/support/`: repeated setup (module/app builders, harnesses), factories/builders, fixtures and shared behaviors (reusable `it`/`describe` blocks).

Rules:

- Reuse an existing helper in `backend/src/integrations/tests/support/` (or an existing `*.test-support.ts`) before adding a new one. Sibling sub-issues of #653 may have added helpers already, so rebase on `main` first.
- Helpers stay module-local. Move one to `backend/src/core/tests/support/` only if this change actually needs it in two modules.
- New helpers go in `tests/support/<name>.ts` and must themselves stay at 300 lines or less. Existing root-level `*.test-support.ts` files are not moved.
- Only test code changes. The production code under test is not modified.

## Acceptance criteria

- No resulting spec or helper file is over 300 lines, and the original `github-app-flow.service.spec.ts` is gone or at 300 lines or less.
- The number of tests (`it` blocks) covering the subject is the same before and after. The only exception is a duplicated case merged into a shared behavior, which the PR must call out.
- Every assertion is kept. In particular, security-relevant assertions (credential masking/`secretHint`, CSRF, cookies, session/authorization flow, abuse guards, rate limits) are neither dropped nor weakened.
- Backend coverage does not drop.
- If a new helper is meant for other specs to reuse, it is documented in `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/integrations.md`.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).

## Split layout

The spec is split along the precedent from #668 (`oauth-app-flow.service.<method>.spec.ts`), with `callback` cut in two because on its own it would sit right at the limit (about 260 lines plus imports and hooks):

| New file | Content (from the current spec) | Approx. lines |
|---|---|---|
| `github-app-flow.service.start.spec.ts` | `describe('start')` (all cases, including the `it.each` replace/validation tables) | ~110 |
| `github-app-flow.service.callback.spec.ts` | `callback` happy path: install/update/replace, connect mode (single installation, sorted/filtered selection, cap at 100, 422 without installation), plus `describe('pickInstallation')` (it is the connect-mode installation choice) | ~150 |
| `github-app-flow.service.callback-errors.spec.ts` | `callback` rejections: `ownership`, `state` (including the parallel-callback single exchange), the "meanwhile" 404/409 cases, cool-off 423, disabled 404, and `error mapping` (including the token revocation on every failure) | ~190 |

The top-level `describe('GithubAppFlowService')` and the nested `describe` names (`start`, `callback`, `ownership`, `state`, `error mapping`, `pickInstallation`) are kept, so test full names stay the same.

Alternatives considered and dropped:

- **Two files (`start` / `callback`)**, as for the OAuth App: `callback` would land at about 290 lines, with no headroom for later cases.
- **One file per nested `describe`** (`ownership`, `state`, `error mapping`, `pickInstallation`, …): it produces 30–80 line files that each repeat the same imports and hooks, and a one-test `pickInstallation` file.

## Shared test support

All new code goes in the existing `support/github-app-flow-helpers.ts` (106 lines today, it stays under 300). No new support file is needed:

- **`INSTALL`**: the `{ installationId: 12345678, setupAction: 'install' }` callback query, exported instead of redeclared in each file.
- **`failures(h, userId = OWNER)`**: the abuse-guard failed-attempt counter, which today is a closure over `h`. It takes the harness explicitly.
- **`useGithubAppFlow(assign, current)`**: registers the shared hooks, mirroring `useOauthAppFlow` in `support/oauth-app-flow-harness.ts`. `beforeEach` builds `buildGithubAppHarness()`. `afterEach` keeps all **three** current canary checks: no `CANARY_FRAGMENT` in any logger call (`inspect`, depth 10), in any stored row's `metadata` **or `secretHint`**, or in any `github_app` state row. Every new spec file calls it, so no file runs without the leak check.

Out of scope: unifying `useGithubAppFlow` with `useOauthAppFlow`. Their checks differ (the OAuth hook checks neither `secretHint` nor state rows), and changing the OAuth specs is outside this issue. That work is tracked in #706.

## Scope

- In scope: the three new spec files, the additions to `support/github-app-flow-helpers.ts`, and the deletion of `github-app-flow.service.spec.ts`.
- Out of scope: production code, other specs (including the `oauth-app-flow` ones), moving or renaming existing support files.
- Docs: `useGithubAppFlow`, `INSTALL` and `failures` are reused by all three files, so `docs/agents/modules/integrations.md` gets a paragraph next to the OAuth App flow one, describing `github-app-flow.service.<concern>.spec.ts` and the hooks.

## Edge cases

- `it.each` rows count as tests: the `start` replace (2 rows) and validation tables and the `state` (4 rows) and `error mapping` (10 rows) tables move whole, never split or flattened.
- Cases that build their own harness (`capped`, `disabled`, `buildGithubAppHarness({ enabled: false })`) are not covered by the `afterEach` leak check today, because it reads `h`. That stays the same: the hook reads `current()`, which returns `h`.
- The `callback` test that asserts `JSON.stringify(result)` holds no `CANARY_FRAGMENT` keeps its inline assertion. The hook does not replace it.

## Testing strategy

- Count tests before and after via `docker-compose` (never on the host), running Jest with `--json` on `github-app-flow.service` and comparing `numTotalTests`. The two numbers must match, with no merged duplicates expected. Also compare the sorted list of full test names: they must be identical, since the `describe` names are kept.
- Lint (`max-lines`), unit, e2e and db specs pass, and backend coverage does not drop.

## Security

Only test code moves. Every security-relevant assertion is kept unchanged: the log/`metadata`/`secretHint`/state-row canary hook in every file, the client-secret check on the redirect URL, the forged/foreign installation rejections, the state replay/ownership/parallel-exchange cases, the counted/not-counted abuse-guard checks, the cool-off, and user-token revocation after every failure.

## Context

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.

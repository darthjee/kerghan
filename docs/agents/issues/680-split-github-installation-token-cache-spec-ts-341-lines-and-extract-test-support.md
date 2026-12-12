# Issue: Split github-installation-token-cache.spec.ts (341 lines) and extract test support

## Description

`backend/src/integrations/tests/github-installation-token-cache.spec.ts` has **341 lines**, which makes it hard to read, review and maintain. Shrink it to files of **300 lines or less** (the backend ESLint `max-lines` limit for source files) by:

- **Splitting the spec by concern**: one file per scenario group, using the existing naming `<subject>.<concern>.spec.ts` (precedents: `auth/tests/authorization-request.service.<method>.spec.ts`, `integrations/tests/github-repo-client.service.<concern>.spec.ts`).
- **Extracting shared code** into `backend/src/integrations/tests/support/`: the repeated setup, the local builders and the counting helpers.

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.

## Problem

The spec mixes six concerns in one 341-line file: minting and reuse, 401 retry handling, eviction (delete, replace, mint in flight), mint failures, the no-leak guarantee, and per-permission-set caching. Its local helpers (`minted`, `paths`, `mints`, `MINT_PATH`, `HOUR`, `USER`) and the shared `beforeEach` (harness, seeded `github_app` row, `list`, `okPage`, `stored`) are defined inline, so they cannot be reused once the file is split.

## Expected Behavior

- No resulting spec or helper file is over 300 lines, and the original `github-installation-token-cache.spec.ts` is gone or at 300 lines or less.
- The number of tests covering the subject is the same before and after: 17 `it`/`it.each` blocks, 20 test cases. The only exception is a duplicated case merged into a shared behavior, which the PR must call out.
- Every assertion is kept. Security-relevant assertions are neither dropped nor weakened. Here that means the "never lets a cached token leave the module" test (prototype surface, result, `inspect` and logger output free of `CANARY`), the `CANARY` mint-body cases, the `Authorization` header checks, and the no-network guard (`installNoNetworkGuard`) in every new spec.
- Backend coverage does not drop.
- If a new helper is meant for other specs to reuse, it is documented in `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/integrations.md`.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).

## Solution

Suggested split (the implementer may adjust it as long as the rules hold):

- `tests/support/installation-token-cache-harness.ts`: `USER`, `HOUR`, `MINT_PATH`, `minted()`, `paths()`, `mints()`, and a setup helper that builds the `GithubServiceHarness`, seeds the `github_app` row and exposes `list`, `okPage` and `stored`. It reuses `integrations-github-harness.ts`, `github-builders.ts` and `no-network-guard.ts` and does not duplicate them.
- `github-installation-token-cache.mint.spec.ts`: metadata-only mint, then listing; concurrent calls with one mint; reuse until `expires_at − 5 min`; the no-leak test.
- `github-installation-token-cache.unauthorized.spec.ts`: the three 401 cases (cached token evicted and retried once, retry also 401, fresh token 401 with no retry and the warn log).
- `github-installation-token-cache.eviction.spec.ts`: the `eviction on delete and replace` describe, plus the two "mint in flight" tests (across a Replace, across an eviction).
- `github-installation-token-cache.mint-failures.spec.ts`: the `mint failures` describe (404/403 to invalid, app-JWT 401 error log, 5xx/rate limit, timeout).
- `github-installation-token-cache.permission-sets.spec.ts`: the `per permission set` describe, with its local `acquire` helper.

Rules:

- Reuse an existing helper in `backend/src/integrations/tests/support/` (or an existing `*.test-support.ts`) before adding a new one. Sibling sub-issues of #653 (#675 to #678 are merged) may have added helpers already, so rebase on `main` first.
- Helpers stay module-local. Move one to `backend/src/core/tests/support/` only if this change actually needs it in two modules.
- New helpers go in `tests/support/<name>.ts` and must themselves stay at 300 lines or less. Existing root-level `*.test-support.ts` files are not moved.
- Only test code changes. The production code under test (`github-installation-token-cache.ts` and the rest) is not modified.

## Benefits

- Each spec covers one concern and fits the 300-line lint limit.
- The token-cache setup and builders can be reused by later specs that exercise the installation token cache.

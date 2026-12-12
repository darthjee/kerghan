# Backend Plan: Split github-installation-token-cache.spec.ts (341 lines) and extract test support

Main plan: [plan.md](plan.md)

## Overview
Split the 341-line `github-installation-token-cache.spec.ts` into five `github-installation-token-cache.<concern>.spec.ts` files. Move its shared setup and local builders into `tests/support/installation-token-cache-harness.ts`. Every spec and helper must stay at 300 lines or less. All 17 `it`/`it.each` blocks (20 test cases) and every assertion are kept.

## Context
- Part of Epic #653. Siblings #675 to #678 used the same approach (for example `github-repo-client.service.<concern>.spec.ts` with `support/github-repo-client-harness.ts` and its `useGithubRepoClient()` hook).
- What the spec has today, all inline:
  - constants `USER = 1`, `HOUR = 3_600_000`, `MINT_PATH = '/app/installations/4242/access_tokens'`;
  - `minted(token?, lifetimeMs?)`, `paths()`, `mints()`;
  - a top-level `beforeEach` that builds `buildGithubServiceHarness()` and seeds a `github_app` row, plus closures `list`, `okPage` and `stored`.
- Existing helpers to reuse instead of redefining:
  - `support/integrations-github-contract.ts` already exports `MINT_PATH` with the same value.
  - `support/integrations-github-fixtures.ts` exports `USER = 1` and `stored(harness, row)`. Its `minted()` takes no arguments, so the token cache needs its own parameterised variant: name it differently, for example `mintedFor(token, lifetimeMs)`, or export it from the new harness.
  - `support/integrations-github-harness.ts` provides `buildGithubServiceHarness`, `START`, `CANARY` and `CANARY_INSTALLATION_TOKEN`. `support/no-network-guard.ts` provides `installNoNetworkGuard`, `fetchMock`, `fetchCalls` and `deferred`. `support/github-builders.ts` provides `jsonResponse`, `listingPage`, `githubRepo`, `replyOnce` and `unauthorized`.

## Steps

- [01 — Extract the token-cache test harness](backend/01-extract-harness.md)
- [02 — Split the spec into concern specs](backend/02-split-spec.md)
- [03 — Verify counts, lint and the test tiers](backend/03-verify.md)

## CI Checks
- `backend`: `docker-compose run --rm kerghan_tests npm run lint` (CI job: lint)
- `backend`: `docker-compose run --rm kerghan_tests npm test` (CI job: backend tests, with coverage)
- `backend`: `docker-compose run --rm kerghan_db_tests` (CI job: db tests). These specs are not db specs, but run the tier to confirm nothing else broke.

## Notes
- Every new spec must call `installNoNetworkGuard()`, either directly or through the setup hook.
- Keep the no-leak test (prototype surface `['acquire','constructor','evict']`, and `CANARY` absent from the result, from `inspect(harness.tokens)` and from logger calls) exactly as it is. It is security-relevant.
- Absolute `fetchCalls()[n]` indexes and `paths().slice(2)` depend on the calls made inside each test since the last guard reset. Moving a test must not change what runs before it in its `beforeEach`.
- Do not move existing root-level `*.test-support.ts` files.

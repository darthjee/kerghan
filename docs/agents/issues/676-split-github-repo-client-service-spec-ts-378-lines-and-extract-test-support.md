# Issue: Split github-repo-client.service.spec.ts (378 lines) and extract test support

## Description

`backend/src/integrations/tests/github-repo-client.service.spec.ts` has **378 lines** (21 `it`/`it.each` blocks). That is above the 300-line backend ESLint `max-lines` limit for source files, and it makes the file hard to read, review and maintain. Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.

## Problem

The spec covers several separate concerns in one file:

- `GithubRepoClientService` › `requests`: fixed endpoints, GET with `redirect: manual`, `api.github.com` only, no `Authorization` without a token, handle URL-encoding, `If-None-Match`, refusing a non-positive page or githubId.
- `GithubRepoClientService` › `bodies`: field mapping, the installation listing shape, dropping malformed entries, non-JSON bodies, the 2 MiB and 64 KiB body caps.
- `GithubRepoClientService` › `error mapping`: 401 without a credential, `rate_limited` with a null `resetAt`, rate limits read from headers only, never following a 3xx.
- `GithubRepoClientService` › `mintInstallationToken`: the exact permissions body, parsing the token into a `Secret`, mint timeout, an over-cap mint body.
- The pure helpers `classifyRepoResponse` and `hasNextLink`.

## Expected Behavior

- No resulting spec or helper file is over 300 lines, and the original `github-repo-client.service.spec.ts` is gone or at 300 lines or less.
- The number of tests (`it` blocks) covering the subject is the same before and after. The only exception is a duplicated case merged into a shared behavior, which the PR must call out.
- Every assertion is kept. In particular, security-relevant assertions (only `api.github.com` is called, no `Authorization` header without a token, `redirect: manual` / never following a 3xx, body-size caps, rate limits read from headers only, minting only the `metadata: read` permission, the token wrapped in a `Secret`) are neither dropped nor weakened.
- Backend coverage does not drop.
- If a new helper is meant for other specs to reuse, it is documented in `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/integrations.md`.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).

## Solution

- **Split the spec by concern** using the existing `<subject>.<concern>.spec.ts` naming (precedents: `github-client.service.<concern>.spec.ts`, `pat.strategy.<concern>.spec.ts` from #675). A suggested split, which the plan may adjust:
  - `github-repo-client.service.requests.spec.ts`: `requests`
  - `github-repo-client.service.bodies.spec.ts`: `bodies`
  - `github-repo-client.service.errors.spec.ts`: `error mapping`
  - `github-repo-client.service.mint.spec.ts`: `mintInstallationToken`
  - `github-repo-response.spec.ts` (or keep these in a slimmed `github-repo-client.service.spec.ts`): `classifyRepoResponse` and `hasNextLink`
- **Extract the shared setup** (the canary `TOKEN`, `START`, the `FakeClock` plus `GithubRepoClientService` built in `beforeEach`, `installNoNetworkGuard()`) into `backend/src/integrations/tests/support/` only if it is repeated across the new files, for example as `support/github-repo-client-harness.ts`.

Rules:

- Before adding a helper, reuse an existing one in `backend/src/integrations/tests/support/` (`github-builders.ts`, `no-network-guard.ts`, `github-client-harness.ts`, …) or an existing `*.test-support.ts`. Sibling sub-issues of #653 may already have added helpers, so rebase on `main` first.
- Helpers stay module-local. Move one to `backend/src/core/tests/support/` only if this change actually needs it in two modules.
- New helpers go in `tests/support/<name>.ts` and must themselves stay at 300 lines or less. Existing root-level `*.test-support.ts` files are not moved.
- Only test code changes. The production code under test is not modified.

## Benefits

- Each spec file covers one concern and stays under the lint limit, so it is easier to read and review.
- Shared setup lives in one place.
- Moves Epic #653 forward.

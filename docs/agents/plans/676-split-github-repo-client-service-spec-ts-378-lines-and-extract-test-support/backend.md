# Backend Plan: Split github-repo-client.service.spec.ts (378 lines) and extract test support

Main plan: [plan.md](plan.md)

## Overview
`github-repo-client.service.spec.ts` has 378 lines: 21 `it(...)` and 11 `it.each(...)` blocks in five groups. Four groups belong to `GithubRepoClientService` (`requests`, `bodies`, `error mapping`, `mintInstallationToken`). The last two top-level `describe`s test pure helpers (`classifyRepoResponse` from `github-repo-response.ts` and `hasNextLink` from `github-http.ts`). Move each group into its own file, and move the setup the service groups share into `tests/support/github-repo-client-harness.ts`. This follows the precedent set by #675 (`pat.strategy.*.spec.ts` with `support/pat-strategy-harness.ts`) and the `github-client.service.<concern>.spec.ts` specs with `support/github-client-harness.ts`.

## Context
- Epic #653: no backend source file over 300 lines (the ESLint `max-lines` limit).
- Already reused as they are: `support/github-builders.ts` (`DEFAULT_RATE_LIMIT`, `githubRepo`, `jsonResponse`, `rateLimitHeaders`, `rawRepo`), `support/no-network-guard.ts` (`fetchCalls`, `fetchMock`, `installNoNetworkGuard`) and `core/tests/support/fake-clock.ts`. `support/github-client-harness.ts` is for `GithubClientService` (another class with other canaries), so it is not a fit. Do not extend it.
- Only test code changes. Production code (`github-repo-client.service.ts`, `github-repo-response.ts`, `github-http.ts`) is not modified.

## Steps

- [01 — Extract the repo-client harness](backend/01-extract-harness.md)
- [02 — Split the spec by concern](backend/02-split-spec.md)
- [03 — Verify counts, coverage and lint](backend/03-verify.md)

## CI Checks
- `backend`: `docker-compose run --rm kerghan_tests yarn lint` (CI job: `backend_checks`)
- `backend`: `docker-compose run --rm kerghan_tests yarn coverage` (CI job: `backend_tests`)

## Notes
- Do not run `yarn`, `npm` or `node` on the host. Run everything through `docker-compose`.
- Rebase on `main` first: sibling sub-issues of #653 may have added helpers to `integrations/tests/support/`.
- Keep every test name the same, so the before/after comparison of the test list is a plain diff.
- No test is merged or dropped, so the PR keeps the same 21 `it` + 11 `it.each` blocks and needs no merged-duplicate callout.

# Backend Plan: Split integrations-github.contract.spec.ts (434 lines) and extract test support

## Overview
`backend/src/integrations/tests/integrations-github.contract.spec.ts` (434 lines) checks that `FakeIntegrationsGithubService` answers exactly what the real `IntegrationsGithubService` / `IntegrationsGithubIssueWriterService` answer, for every shared GitHub builder case. Split it into one spec per concern, each 300 lines or less, and extract the shared contract helpers into `tests/support/integrations-github-contract.ts`. Only test code and the docs/comments that name the file change.

## Context
The spec holds three independent top-level `describe` blocks:

1. **`IntegrationsGithubService ↔ FakeIntegrationsGithubService (fake fidelity)`**: lines ~33–160. `AUTHENTICATED_ROWS` × operations with a `pat` integration, the same rows unauthenticated (minus `unauthorized` and `listRepositories`), and `integrationUnusable` (`missing` / `status` / `type_disabled`) with no GitHub call.
2. **`issue operations ↔ FakeIntegrationsGithubService (fake fidelity)`**: lines ~162–368. `ISSUE_ROWS` with a `pat` integration; `with a github_app integration` (`APP_ROWS` after a mint, per-operation mint permissions against `MINT_PATH`, and a 401 on a fresh token answers `unavailable (unexpected)`); and `requests` (URL encoding plus `If-None-Match`, the probe URL, the exact PATCH diff, single-call moved/off-host redirects, two-call rename, and no call for an unusable integration).
3. **`FakeIntegrationsGithubService`**: lines ~370–434, five `it` blocks on the fake's own behavior (answer order/stickiness/unscripted throw, `hold`, usable/full integration lists, the `listIntegrations` allowlisted keys matched against the real service).

There are 10 literal `it`/`it.each` blocks plus `describe.each` rows, so compare the **number of tests Jest runs**, not literal `it` blocks.

Existing support to reuse, not duplicate: `github-builders.ts` (cases, `replyOnce`, `jsonResponse`), `integrations-github-harness.ts` (`buildGithubServiceHarness`, `GithubServiceHarness`, `START`), `no-network-guard.ts` (`installNoNetworkGuard`, `fetchMock`, `fetchCalls`), `fake-integrations-github.service.ts`.

## Steps

- [01 — Extract the contract support helper](backend/01-extract-contract-support.md)
- [02 — Split the spec by describe block](backend/02-split-spec.md)
- [03 — Update references and verify counts](backend/03-update-references-and-verify.md)

## CI Checks
- `backend`: `docker-compose run --rm kerghan_tests yarn lint` (CI: backend lint)
- `backend`: `docker-compose run --rm kerghan_tests yarn test` (CI: backend unit + e2e specs)
- `backend`: `docker-compose run --rm kerghan_db_tests` / `make db-tests` (CI: backend db specs). No db spec is touched, but the issue requires it to pass.

## Notes
- Never run `yarn`/`node`/`jest` on the host; always through `docker-compose`.
- Rebase on `main` first: sibling sub-issues of #653 (#660–#664) already added helpers under `integrations/tests/support/`. Check them before creating anything new.
- Test bodies move verbatim. Only imports change, plus renamed constants if a clash forces it. Do not change any `expect`.
- The production code and `support/fake-integrations-github.service.ts` are not modified.
- File names follow the issue: `integrations-github.contract.repos.spec.ts`, `integrations-github.contract.issues.spec.ts`, optionally `integrations-github.contract.issue-requests.spec.ts`, and `integrations-github.contract.fake.spec.ts` (the user had no preference on the fake self-tests' name, so keep this one).

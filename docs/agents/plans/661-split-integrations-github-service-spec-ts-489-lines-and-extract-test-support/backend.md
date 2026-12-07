# Backend Plan: Split integrations-github.service.spec.ts (489 lines) and extract test support

Issue: [661-split-integrations-github-service-spec-ts-489-lines-and-extract-test-support.md](../../issues/661-split-integrations-github-service-spec-ts-489-lines-and-extract-test-support.md)

## Overview
Move the file-local fixtures of `integrations-github.service.spec.ts` into `tests/support/`. Then split the spec's eight `describe` groups into four concern files, all built on the existing `buildGithubServiceHarness()`. Every test and assertion is kept, and the docs that cite the old file name are updated.

## Context
- The spec builds a fresh `GithubServiceHarness` in a top-level `beforeEach`, calls `installNoNetworkGuard()`, and has eight groups: integration identity, `listUsableIntegrations`, `listIntegrations`, non-usable integrations, requests, status compare-and-set, the credential canary sweep, and issue reads.
- **Test baseline: 40 tests.** That is 21 plain `it` blocks plus 19 `it.each` rows from 7 `it.each` tables: identity 3, non-usable 3, compare-and-set 2 + 2 + 5, issue reads 2 + 2. The split must keep all 40.
- These file-local declarations are used across groups: `USER`, `INTRUDER`, `minted()`, `stored()`, `ISSUE_REPO`, `ISSUE_NUMBER`, `CANARY_TITLE`, `CANARY_BODY`.
- `support/integrations-github-harness.ts` is already 232 lines, and `support/github-builders.ts` is 284 lines. Adding the fixtures to either one would leave it close to the 300-line limit, so they go in a new file.
- Other specs (`integrations-github.contract.spec.ts`, `integrations-github-issue-writer.service.spec.ts`, `github-installation-token-cache.spec.ts`) have their own copies of `minted`/`stored`-like helpers. Removing those duplicates is **out of scope**: this issue changes only the subject spec.

## Steps

- [01 — Extract the spec fixtures into support](backend/01-extract-fixtures.md)
- [02 — Split the spec by concern](backend/02-split-spec.md)
- [03 — Update docs that cite the old spec](backend/03-update-docs.md)

## CI Checks
- `backend`: `docker-compose run --rm kerghan_tests` for lint and unit specs (CI jobs: `backend_tests`, `backend_checks`). Check the exact service names in `docker-compose.yml` or the `Makefile`. Never run yarn or node on the host.
- `backend` db specs: `make db-tests` (CI job: `backend_db_tests`). No db spec is touched, but they must still pass.

## Notes
- Rebase on `main` first: sibling #653 sub-issues may have added support helpers in the meantime.
- Count the tests before and after with `--verbose` or `--listTests` + `-t`, and state the 40 → 40 result in the PR.
- The production code under test is not modified.

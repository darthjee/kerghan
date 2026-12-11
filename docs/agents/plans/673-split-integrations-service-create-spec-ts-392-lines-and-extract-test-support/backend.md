# Plan: Split integrations.service.create.spec.ts (392 lines) and extract test support

Issue: [673-split-integrations-service-create-spec-ts-392-lines-and-extract-test-support.md](../../issues/673-split-integrations-service-create-spec-ts-392-lines-and-extract-test-support.md)

## Overview
Bring `backend/src/integrations/tests/integrations.service.create.spec.ts` (392 lines) under the 300-line `max-lines` limit by splitting it by concern (create, create failures, replace credential) and moving its local helpers and the strict canary `afterEach` into `backend/src/integrations/tests/support/integrations-service-spec.ts`. Only test code and docs change.

## Context
- Part of Epic #653. Sibling precedent: #671 (`github-app-flow-helpers.ts` + `useGithubAppFlow` hook, documented in `docs/agents/modules/integrations.md`).
- Today the spec has one outer `describe('IntegrationsService (create and replace credential)')` that builds `buildIntegrationsHarness()` in `beforeEach` and, in `afterEach`, asserts via `expectNoCanary` that no canary fragment appears in `harness.logger.warn/error/info.mock.calls` nor in the stored rows' `metadata`, `secretHint`, `githubLogin`, `label`.
- Local helpers (lines 1–36): `USER = 7`, `envelope(overrides)`, `httpError(promise)` (asserts `toBeInstanceOf(HttpException)`), `expectNoCanary(value)`.
- Out of scope: `integrations.service.manage.spec.ts` and `integrations.service.test-connection.spec.ts` keep their own helpers.

## Steps

- [01 — Add the shared service-spec helper](backend/01-add-service-spec-helper.md)
- [02 — Split the spec into three files](backend/02-split-spec.md)
- [03 — Document the helper](backend/03-document-helper.md)

## CI Checks
- `backend`: `docker-compose run --rm kerghan_tests yarn coverage` (CI job: `backend_tests`)
- `backend`: `docker-compose run --rm kerghan_tests yarn lint` (CI job: `backend_checks`)

## Notes
- Record the test count before the change (Jest total for `integrations.service.create`, where the `it.each` counts as 6, and the source `it`/`it.each` count) and state both before/after numbers in the PR; they must match.
- Every assertion moves verbatim; in particular canary absence, `secretHint`, fresh IV on re-encryption, cool-off 423 and counted failures, the integration cap 409 with its in-lock recheck (`LOCK_OWNER_ROW_SQL`), and 404 for a foreign uuid before payload/cool-off validation.
- Rebase on `main` first; reuse any helper siblings of #653 may have added.

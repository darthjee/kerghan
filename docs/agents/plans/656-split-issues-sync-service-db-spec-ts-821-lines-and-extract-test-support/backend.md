# Backend Plan: Split issues-sync.service.db-spec.ts (821 lines) and extract test support

Issue: [656-split-issues-sync-service-db-spec-ts-821-lines-and-extract-test-support.md](../../issues/656-split-issues-sync-service-db-spec-ts-821-lines-and-extract-test-support.md)

## Overview
`backend/src/issues/tests/issues-sync.service.db-spec.ts` (821 lines, 56 `it` blocks plus several `it.each`) tests the reconcile of `IssuesSyncService` on real MySQL with a scripted GitHub. Split it into 8 concern files and extract the shared setup into one support helper. Only test code changes.

## Context
- All 12 `describe` groups share closures defined in the top-level `describe`: `harness` (`buildIssuesDbHarness` in `beforeAll`, `close` in `afterAll`), `service = harness.get(IssuesSyncService)`, and `world`, `run`, `state`, `calls`, `puts`, `scriptPut`, plus the module-level dates `EARLIER`, `TM`, `LATER`, `PUT_AT`.
- Existing helpers to reuse: `support/issues-db-harness.ts`, `support/sync-fixture.ts` (166 lines: `buildSyncWorld`, `readState`, `scriptGet`, `githubCase`, `uuidsOf`, `SYNC_*`), `support/intruder-baseline.ts`, `support/integration-refs.ts`, `integrations/tests/support/github-builders.ts`, `repositories/tests/support/two-user-baseline.ts`.
- ESLint turns `max-lines` **off** for `*.spec.ts` / `*.e2e-spec.ts` / `*.db-spec.ts` (`backend/eslint.config.mjs`), so the 300-line limit on split specs is checked by hand (`wc -l`); support files under `tests/support/` are `.ts` and fall under the lint `max-lines: 300` warning.
- Precedent for the split shape: `issues/tests/issues.service.<method>.db-spec.ts`, `projects.service.<method>.db-spec.ts`.

## Steps

- [01 — Extract the reconcile harness](backend/01-extract-reconcile-harness.md)
- [02 — Split the spec by concern](backend/02-split-spec-by-concern.md)
- [03 — Verify counts, coverage and docs](backend/03-verify-counts-coverage-docs.md)

## CI Checks
- `backend` lint and unit: `docker-compose run --rm kerghan_tests yarn lint` and `yarn coverage` (CI job: `backend_tests`)
- `backend` db tier: `make db-tests` (`docker-compose run --rm kerghan_db_tests`, runs `yarn test:db`)

## Notes
- Rebase on `main` first: sibling sub-issues of #653 may have added helpers to `issues/tests/support/`.
- Never run `yarn`/`node` on the host; always through `docker-compose`.
- Production code under `backend/src/issues/` is not modified.

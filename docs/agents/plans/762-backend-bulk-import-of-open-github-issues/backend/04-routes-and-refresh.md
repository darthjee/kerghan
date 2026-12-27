# Routes and project refresh

- `POST /projects/:projectId/issues/import-open.json`: rate limit (counted once in the link window), access, cap, repository checks, in the single import's order; then under the project lock start a run (`202`) or answer the running one (`200`), resetting counts and `claimed_at`; enqueue after commit.
- `POST /projects/:projectId/issues/import-open/status.json`: `{ import }` or `{ import: null }`.
- `import` = `{ state, imported, skipped, capReached, failureReason, retryAt, startedAt, finishedAt }`.
- Class is `user-scoped` with `X-Skip-Cache`, no body, never warmed.
- `refresh.json`: after enqueuing reconciles, start the import (no start when the project is full or the last `done` run finished under 60 seconds ago) and add `import`. A start failure is logged and never fails the refresh. A project with no links is listed too.

Tests: routes, access matrix, registered routes, `202`/`200`, one run under concurrent calls `(db)`, refusals with no GitHub call, rate-limit window, refresh behaviour.

Relies on: [import.md](../../../specs/next-workable-issue/import.md#routes), [project refresh](../../../specs/next-workable-issue/import.md#project-refresh)

## Files to Change
- `backend/src/issues/issue-imports.controller.ts`, `issue-imports.service.ts`, `issue-import-presenter.ts` — new.
- `backend/src/issues/issue-sync-triggers.service.ts`, `types/issues-api.types.ts`, `issues.module.ts`.
- `backend/src/issues/tests/` — new specs, `issues-routes.access-matrix.e2e-spec.ts`, `support/registered-routes.ts`, `support/build-issues-test-app.ts`, fakes, `issue-sync-triggers.service.spec.ts`.

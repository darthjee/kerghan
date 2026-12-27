# Tables, stores and skips

- Migration for `issues_imports`: unique `project_id`, `state`, `imported`, `skipped`, `cap_reached`, `failure_reason`, `retry_at`, `started_at`, `finished_at`, `heartbeat_at`, `claimed_at`.
- Migration for `issues_import_skips`: `int` auto-increment `id`, `project_id`, `github_issue_id` (same type as on links), unique (`project_id`, `github_issue_id`).
- Entities and stores. Reading a `running` row whose heartbeat is older than 5 minutes answers `failed` / `interrupted` with `finishedAt` `null`, without writing.
- Unlink records the skip in its transaction (project lock already held). Single import and attach delete it in the writer transaction.
- Cascades for project deletion and `user.deleted`, in the module's lock order.

Tests: migration, unlink records, import and attach remove, deleting the kept issue keeps the record, cascades `(db)`.

Relies on: [import.md](../../../specs/next-workable-issue/import.md#unlinked-issues)

## Files to Change
- `backend/src/database/migrations/` — two migrations; `database/tests/issues-migrations.db-spec.ts`.
- `backend/src/issues/entities/` — `issue-import.entity.ts`, `issue-import-skip.entity.ts`, `index.ts`.
- `backend/src/issues/issue-import-store.ts`, `issue-import-skip-store.ts` — new.
- `backend/src/issues/issue-links.service.ts`, `issue-link-writer.ts`, `project-links.ts`, `issues-events.listener.ts`, `issues.module.ts`.

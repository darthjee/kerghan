# Data model

Add the `issues_dependencies` table: a directed edge (`blocked_issue_id` is blocked by
`blocking_issue_id`), a unique index on the pair, no physical FK (logical FK only, matching the
module's existing tables), and the additive `blockedByCount`/`blockingCount` on every issue
response.

Relies on: [model.md](../../../specs/issue-dependencies/model.md)

Follow `backend/src/issues/entities/issue-github-link.entity.ts` and
`backend/src/issues/entities/issue-pending-write.entity.ts` as the exact entity/migration pattern
to mirror (plain `@Column({ name: 'snake_case' })`, no `@ManyToOne`, `@Index('idx_<table>_<cols>',
[...], { unique })`).

- Entity `backend/src/issues/entities/issue-dependency.entity.ts`:
  - `id` (`@PrimaryGeneratedColumn()`, internal, never exposed).
  - `blocked_issue_id` (`int`), `blocking_issue_id` (`int`) — plain columns, logical FK to
    `issues.id`.
  - `created_at` (`datetime`, from the injected `Clock`, matching how `issue-github-link.entity.ts`
    stamps its own timestamps).
  - `synced_at` (`datetime`, nullable).
  - `sync_failed_reason` (`varchar(32)`, nullable) — values `retries_exhausted`, `forbidden`,
    `validation_failed` (no DB enum/check constraint, matching the module's convention of plain
    `varchar` for this kind of reason column).
  - Unique index `idx_issues_dependencies_blocked_blocking` on `(blocked_issue_id,
    blocking_issue_id)`.
  - Add the new entity to the barrel `backend/src/issues/entities/index.ts`.
- Migration `backend/src/database/migrations/<timestamp>-issues-create-issues-dependencies.ts`
  (confirm the next free timestamp right before creating the file): `TABLE_NAME =
  'issues_dependencies'`, `COLUMNS` using `idColumn()` from `./helpers.js` plus the columns above,
  an exported `ISSUES_DEPENDENCIES_INDEXES` array with the unique index, class
  `IssuesCreateIssuesDependencies<timestamp>` implementing `MigrationInterface`, `down` just drops
  the table — mirror `20261120120029-issues-create-issues-github-links.ts`'s shape and JSDoc
  exactly (logical-FK-only, what `down` does).
- Service-level rules (wherever the module's existing single access check and delete cascades
  live, alongside `issues.service.ts`/the cascade logic `issue-github-link`/`issue-pending-write`
  already follow for issue/project delete and `user.deleted`):
  - Ownership: both issues resolve to the caller's own project(s) (not necessarily the same
    project) — reuse the existing issue → project → `user_id` check.
  - Self-reference (`blocked_issue_id = blocking_issue_id`) is refused before any row is written.
  - Duplicate `(blocked_issue_id, blocking_issue_id)` is refused, not silently ignored (surfaced as
    `ISSUE_DEPENDENCY_ALREADY_EXISTS` in Step 2).
  - Cascade on issue delete: remove every `issues_dependencies` row where the issue is either side,
    in the same transaction as the issue delete.
  - Cascade on project delete: dependency rows for that project's issues are deleted the same way,
    in the same lock order as the module's existing project-delete cascade (after the issues,
    before the links/markers it already deletes).
  - Cascade on `user.deleted`: fold into the Issues module's existing listener, removing dependency
    rows for the deleted user's issues in the same transaction as their issues, projects, links and
    markers.
  - `blockedByCount`/`blockingCount`: computed from this table (`COUNT(*) WHERE blocked_issue_id =
    :id` / `WHERE blocking_issue_id = :id`), added to every existing response shape that already
    returns an issue (`show.json`, the list, `create.json`, `edit.json`, …) with no existing field
    changing shape.

## Files to Change

- `backend/src/issues/entities/issue-dependency.entity.ts` — new entity.
- `backend/src/issues/entities/index.ts` — export the new entity.
- `backend/src/database/migrations/<timestamp>-issues-create-issues-dependencies.ts` — new
  migration.
- `backend/src/issues/issues.service.ts` (or wherever the module's cascade/access-check logic for
  issue/project delete and `user.deleted` actually lives — confirm the exact file(s) when
  implementing) — add the three cascade paths and the ownership/self-reference/duplicate checks.
- Issue response mapper(s) (wherever the existing issue DTO/response shape is assembled) — add
  `blockedByCount`/`blockingCount`.

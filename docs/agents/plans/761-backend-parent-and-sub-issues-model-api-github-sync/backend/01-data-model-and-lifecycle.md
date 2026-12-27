# Data model and lifecycle
Create `issues_sub_issues` (`id`, `parent_issue_id`, `child_issue_id`, `created_at`, `synced_at`, `sync_failed_reason`), unique on `child_issue_id`, logical FKs only, with a parent index for counting.

Add a store (CRUD, ancestor and subtree-height walks, direct child count, batch parent and count reads) and wire every cascade:

- issue delete, project purge and `user.deleted`: delete rows where an affected issue is either side, nothing queued for GitHub;
- unlink: reset `synced_at` and `sync_failed_reason` for either side and discard queued removals involving the issue;
- link: after the commit, bump the child's marker for each unsynced, unfailed row whose two sides are now linked (cross-owner excluded), as `backfillOnLink` does for dependencies.

Lock order: projects, issues, dependencies, sub-issues, links, markers.

Relies on: [sub-issues.md](../../../specs/next-workable-issue/sub-issues.md#relationship) and the issue's "Lifecycle of a relationship".

## Files to Change
- `backend/src/database/migrations/<timestamp>-issues-create-issues-sub-issues.ts` — new table (timestamp after `20261227120033`)
- `backend/src/issues/entities/issue-sub-issue.entity.ts`, `entities/index.ts` — entity
- `backend/src/issues/issue-sub-issue-store.ts` — new store
- `backend/src/issues/issue-parent-removal-queue.ts` — in-memory removal queue (child to parents), like `issue-dependency-removal-queue.ts`
- `backend/src/issues/issues.service.ts`, `project-links.ts`, `issues-events.listener.ts`, `issue-links.service.ts` — cascades, unlink reset, backfill
- `backend/src/database/tests/issues-migrations.db-spec.ts`, `backend/src/issues/tests/column-allowlist.spec.ts` — cover the table

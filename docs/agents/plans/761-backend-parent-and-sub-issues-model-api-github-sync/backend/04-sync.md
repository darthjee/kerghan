# Sync
Add a parent sync step run by the reconcile after fields, labels and dependencies. It receives bound calls from `IssuesSyncService`, using the integration that served the child. A rate limit stops later steps; the marker is kept while anything is owed.

- **Removals first**, then the pending create, then the pull. While a removal is still owed, the create waits. `404` on removal is success.
- **Push** only a syncable pair (both linked, neither `gone`, repositories available, same owner). `201` sets `synced_at`; a `422` confirmed by `getParentIssue` counts as synced; a different GitHub parent gives `validation_failed`; `403` gives `forbidden`; transient failures retry, then `retries_exhausted`. The link's status never changes.
- **Pull** calls get parent on every reconcile, also after a `304`. "No parent" is trusted only when the issue `GET` succeeded. It runs under the owner's project locks, checks cycles, ignores limits, ignores unmapped parents and queued-removal pairs, keeps any unsynced or local-only local row, and replaces a synced row (delete, then create). It removes a synced row only when the pair is syncable.

Relies on: [sub-issues.md](../../../specs/next-workable-issue/sub-issues.md#github-sync) and the issue's "Push and pull edge cases".

## Files to Change
- `backend/src/issues/issue-parent-sync.ts`, `issue-sub-issue-sync-store.ts` — push, pull and their queries
- `backend/src/issues/issues-sync.service.ts`, `issues.module.ts` — call the step, combine its outcome with the dependency one
- `backend/src/issues/tests/` — sync db-specs for the spec's "Required tests" (except `epic`) and the issue's extra cases; keep the writer-boundary and no-GitHub specs passing

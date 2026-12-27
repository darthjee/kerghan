# Reconcile
Merge labels per name against `base_labels`. Removals first, then one `POST`; verify every added name came back (`forbidden` otherwise); `422` ends `sync_failed` with the new reason `validation_failed` and no retry. Commit what was pushed to the base, keep the marker on a partial failure, skip pulled labels when the marker revision moved, and set `etag` to `NULL` after any label write. Unlinking keeps labels and drops `base_labels`; `gone` links stay local.

Relies on: [labels.md](../../../specs/next-workable-issue/labels.md#github-sync)

## Files to Change
- `backend/src/issues/` — a new label merge/push file; `issues-sync.service.ts` (279 lines) only delegates; `issue-sync-commit.ts`, `issue-sync-reader.ts`, `issue-sync-status.ts`, `issue-markers.ts`
- The link entity and presenter — the `validation_failed` reason

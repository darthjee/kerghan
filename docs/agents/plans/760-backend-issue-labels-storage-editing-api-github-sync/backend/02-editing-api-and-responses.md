# Editing API and responses
Accept `labels` in `create.json` and `edit.json` with the input limits (50 code points, 100 names, no `.`/`..`, no duplicates by `labelKey`, `null` rejected, no value echoed). Return `labels`, ordered by `labelKey`, on every issue response and listing row (one query per page). A set equal by `labelKey` writes nothing; a change updates `updated_at` and, on a `linked` or `sync_failed` link, bumps the pending marker in the same transaction and enqueues one reconcile. Search results and dependency objects do not change.

Relies on: [labels.md](../../../specs/next-workable-issue/labels.md#editing-api)

## Files to Change
- `backend/src/issues/dto/` — `labels` on create and edit
- `backend/src/issues/issue-response.ts`, `types/issues-api.types.ts` — the new field
- `backend/src/issues/issues.service.ts` — delegate only (297 of 300 lines: move code out as needed)

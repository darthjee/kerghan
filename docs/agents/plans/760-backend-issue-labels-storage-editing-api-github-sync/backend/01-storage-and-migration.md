# Storage and migration
Add the `issues_labels` table and its entity, and `base_labels` (JSON, `NULL` means empty) on `issues_github_links`. The same migration sets `etag` to `NULL` on every link. Add `labelKey` (NFC, then `toLowerCase()`) as one pure function, and a label store that loads labels for many issues in one query, replaces an issue's set under the issue lock, and deletes rows on every cascade (issue, project, `user.deleted`). `name_key` is `varchar(512)` with `utf8mb4_0900_bin`.

Relies on: [labels.md](../../../specs/next-workable-issue/labels.md#storage)

## Files to Change
- `backend/src/database/migrations/` — new migration with `up` and `down`
- `backend/src/issues/entities/` — new label entity; `base_labels` on the link entity
- `backend/src/issues/` — `labelKey` and a label store (new files); the existing delete paths call it

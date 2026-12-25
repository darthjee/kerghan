# Issue dependencies — Data model

Part of [the hub](specs.md). A fifth table in the Issues module: `issues_dependencies`, named like
`issues_github_links` (prefixed with the module name), following the module's existing conventions
([data-model.md](../../modules/issues/data-model.md#overview-and-module-layout)): `int`
auto-increment `id`; plain `int` logical FKs (no physical constraint); `datetime` timestamps from
the injected `Clock`; index names `idx_<table>_<cols>`.

## `issues_dependencies`

| Column | Type | Notes |
|---|---|---|
| `id` | `int` auto-increment | Internal; never exposed. |
| `blocked_issue_id` | `int` | Logical FK to `issues.id`. The issue that is blocked. |
| `blocking_issue_id` | `int` | Logical FK to `issues.id`. The issue that blocks it. |
| `created_at` | `datetime` | |
| `synced_at` | `datetime NULL` | Set once this edge has been confirmed pushed to GitHub (both sides
  linked at the time, call succeeded). `NULL` while local-only or pending push. |
| `sync_failed_reason` | `varchar(32) NULL` | Set when the push exhausted its retries or GitHub
  refused it outright; `NULL` otherwise. Values: `retries_exhausted`, `forbidden`,
  `validation_failed`. Scoped to this edge only — unlike a link's `status_reason`, it never changes
  a link's own `status` and never pauses the rest of that issue's field sync ([sync.md](sync.md#failure-is-per-edge)). |

- A directed edge: "`blocked_issue_id` is blocked by `blocking_issue_id`". There is no stored
  inverse; "what does issue X block" is always the reverse query
  (`WHERE blocking_issue_id = X`), matching GitHub's own API shape (it has no write endpoint for
  the reverse "blocking" direction either).
- **Uniqueness.** Unique index `idx_issues_dependencies_blocked_blocking` on
  `(blocked_issue_id, blocking_issue_id)`. A duplicate add is refused, not silently ignored
  ([api.md](api.md#errors)).
- **Ownership.** Both issues must resolve to the caller's own project(s) — not necessarily the
  *same* project; a user's issues across different projects can block each other, mirroring
  GitHub's own cross-repository support. Access is checked the same way the rest of the module
  checks it (issue → project → `user_id`).
- **Self-reference is refused** (`422 ISSUE_SELF_DEPENDENCY`, [api.md](api.md#errors)):
  `blocked_issue_id = blocking_issue_id` never exists as a row.
- **No cycle detection in v1.** `A` blocked by `B` blocked by `A` is accepted (an accepted
  limitation: GitHub's own documented API gives no indication it guards against cycles either).
- **Cascade on issue delete.** Deleting a Kerghan issue (`issues.md`'s existing hard delete, refused
  while a GitHub link exists) also deletes every `issues_dependencies` row where that issue is
  either side, in the same transaction as the issue delete.
- **Cascade on project delete.** Project deletion already hard-deletes its issues
  ([data-model.md](../../modules/issues/data-model.md#issues-kerghan-issues)); dependency rows for
  those issues are deleted the same way, in the same lock order (after the issues, before the
  links/markers it already deletes, since a dependency row references only `issues.id`).
- **Cascade on `user.deleted`.** Folded into the Issues module's existing listener
  ([data-model.md](../../modules/issues/data-model.md#edge-cases)): dependency rows for the
  deleted user's issues are removed in the same transaction as their issues, projects, links and
  markers.
- **No new field on `issues` or `issues_github_links`.** This is purely additive: a new table only.
  Existing responses gain two additive counts, `blockedByCount` and `blockingCount`, computed from
  this table ([api.md](api.md#issue-object)) — no existing column or response field changes shape.

## Required tests

- Unique index rejects a duplicate `(blocked_issue_id, blocking_issue_id)` pair `(db)`.
- Self-reference is refused before any row is written.
- Deleting either issue cascades the dependency row; deleting a project cascades through its
  issues; `user.deleted` cascades through projects, issues and dependency rows in one transaction.
- `blockedByCount`/`blockingCount` match the row counts exactly, including after a cascade delete.
- A dependency between issues of two different projects of the same user is accepted; of two
  different users is refused with `404` on whichever id the caller doesn't own.

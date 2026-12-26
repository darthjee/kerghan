# Next workable issue: Parent and sub-issues

Part of [the hub](specs.md). A Kerghan issue can be a sub-issue of another, mirroring GitHub's
native sub-issues. The next-issue route uses it for its `epic` filter. It follows the shape of the
[#739 spec](../issue-dependencies/specs.md), the other relationship between two issues.

GitHub sources: [REST sub-issues](https://docs.github.com/en/rest/issues/sub-issues),
[adding sub-issues](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/adding-sub-issues).

Out of scope: ordering of sub-issues, a sub-issue progress summary, adding sub-issues from the
parent's page, and any workflow tied to a parent's state.

## Relationship

- **One parent per issue.** GitHub's docs imply it (`replace_parent`, a single "get parent"
  object).
- A new table, `issues_sub_issues`: `int` auto-increment `id` (never exposed),
  `parent_issue_id`, `child_issue_id` (logical FKs to `issues.id`), `created_at`, `synced_at`
  (`datetime NULL`), `sync_failed_reason` (`varchar(32) NULL`), with the meanings and values of
  the [#739 table](../issue-dependencies/model.md#issues_dependencies).
- Unique index on `child_issue_id` alone.
- **Ownership:** both issues belong to the caller's own projects. Another user's issue answers
  `404`, like a missing one.
- An issue cannot be its own parent.
- **Cascades:** deleting either issue, its project or its user deletes the row in the same
  transaction. Sub-issues of a deleted parent are kept and have no parent.
- A parent's state changes nothing on its sub-issues, and the reverse. No workflow is enforced.

### Cycles and limits

- **Cycles are refused:** `422 ISSUE_PARENT_CYCLE`. A hierarchy is a tree. #739 accepts dependency
  cycles; that does not change.
- **Limits mirror GitHub's**, as fixed constants: 100 sub-issues per parent
  (`409 ISSUE_SUB_ISSUES_LIMIT_REACHED`) and 8 nested levels, meaning an issue has at most 8
  ancestors, counting the whole subtree being attached (`409 ISSUE_PARENT_DEPTH_EXCEEDED`).
- A pull applies GitHub's relationships even past these limits. The cycle rule still applies.

### Locking

- Set runs in one transaction that locks the caller's live project rows in ascending id order, so
  two concurrent requests cannot create a cycle or pass a limit.
- A pull that creates a row checks for cycles under the same lock.

### `epic` filter

- It covers **every descendant**, not only direct sub-issues, so nested epics work. The walk is
  bounded by the depth limit.
- The `epic` issue itself is not a candidate.
- The walk may pass through issues of other projects of the caller; only issues of the requested
  repository are candidates.

## GitHub sync

Reuses the existing reconcile job, pending marker and triggers, as
[#739's sync](../issue-dependencies/sync.md) does.

### Operations

`{number}` is an issue number; `sub_issue_id` is the child's global id, already stored as
`github_issue_id`.

| Operation | Service | Request |
| --- | --- | --- |
| `getParentIssue` | `IntegrationsGithubService` | `GET /repos/{owner}/{repo}/issues/{childNumber}/parent` |
| `addSubIssue` | `IntegrationsGithubIssueWriter` | `POST /repos/{owner}/{repo}/issues/{parentNumber}/sub_issues`, body `{ sub_issue_id }` |
| `removeSubIssue` | `IntegrationsGithubIssueWriter` | `DELETE /repos/{owner}/{repo}/issues/{parentNumber}/sub_issue`, body `{ sub_issue_id }` |

- The sub-issue list and reprioritize endpoints are not used: sub-issue order is not stored, and
  "which are the sub-issues of X" is a local reverse query.
- The two writes are added to the
  [write allowlist](../../modules/issues/security.md#what-the-write-may-send), with a body of
  `sub_issue_id` only. `replace_parent` is never sent.
- **Permissions:** the Issues repository permission, `read` for the get and `write` for add and
  remove. These are the existing permission sets; nothing new is requested. A contract spec with an
  opt-in live mode, as in #739, confirms this, including what "get parent" answers when there is no
  parent (assumed `404`).

### Push

- **The child side owns the relationship:** set and remove bump the pending marker of the child's
  link, in the same transaction. The path of a write uses the parent's repository and number.
- Synced only while **both** issues are linked; otherwise local-only, and pushed once the second
  side is linked. A push re-checks that both sides are still linked.
- A job pushes queued removals first, then pending creates, then pulls.
- Removals are in-memory and best-effort, as in #739; a queued removal is discarded when the pair
  is set again or either side is unlinked. `404` on removal is success.
- **Outcomes:** `201` sets `synced_at`. A `422` where GitHub already reports that parent counts as
  synced. `403` gives `forbidden`, other refusals `validation_failed`, transient failures
  `retries_exhausted`, within the module's existing retry budget.
- **GitHub has another parent than a pending local one:** `replace_parent` is never sent. The push
  is refused and the row shows `validation_failed`; nothing on GitHub is overwritten. The user
  removes the local parent, and the next pull brings GitHub's. This follows #739: problems are
  surfaced, never auto-corrected.

### Pull

- Every reconcile of the child's link calls "get parent". It never relies on the ETag or
  `parent_issue_url`, since GitHub does not document whether a parent change alters the ETag. This
  costs one extra call per reconcile.
- A "no parent" answer is trusted only when the issue `GET` of the same job succeeded.
- A GitHub parent that maps to one of the user's linked Kerghan issues is created locally with
  `synced_at` set. One that maps to none is ignored, as is one that would close a local cycle.
- A synced row is removed by the pull only while both sides are linked and syncable. A row pending
  push is left alone.
- When GitHub moved the child to another parent, the old row is deleted before the new one is
  created.

### Across repositories and owners

- GitHub allows sub-issues across repositories of **the same owner only**.
- Kerghan accepts any two of the caller's issues. A linked pair whose repositories have different
  owners (compared case-insensitively) is local-only: never pushed, never removed by a pull, and
  reported with `syncState` `local`.

### Failures, retries and rate limits

- **Failure is per relationship:** `sync_failed_reason` never changes the link's `status` and never
  pauses the other synced fields.
- Retries, rate limits and integration selection are those of the
  [module](../../modules/issues/sync.md).

## API

Nested under the existing issue routes and subject to
[every route rule](../../backend/routes/issues.md#every-route).

```text
POST /projects/:projectId/issues/:issueId/parent/set.json      (body: { parentIssueId })
POST /projects/:projectId/issues/:issueId/parent/remove.json
POST /projects/:projectId/issues/:issueId/sub-issues.json      (list)
```

- `parentIssueId` is a public uuid and may name an issue of another project of the caller.
- Every issue response gains `parent` (`{ id, title, state, projectId, syncState,
  syncFailedReason }` or `null`) and `subIssueCount`. `syncState` is derived as in the
  [#739 API](../issue-dependencies/api.md#dependency-object), and is also `local` for a
  cross-owner pair.
- The list returns the sub-issues with the same `syncState` fields.

### Errors

Set checks in this order:

| Check | Answer |
| --- | --- |
| Either issue is not the caller's | `404 NOT_FOUND` (`Issue not found`) |
| Self-parent | `422 ISSUE_SELF_PARENT` |
| The issue already has a parent (changing it is remove then set) | `409 ISSUE_PARENT_ALREADY_SET` |
| Cycle, direct or indirect | `422 ISSUE_PARENT_CYCLE` |
| Depth limit | `409 ISSUE_PARENT_DEPTH_EXCEEDED` |
| Sub-issue count limit | `409 ISSUE_SUB_ISSUES_LIMIT_REACHED` |

Remove answers `404 NOT_FOUND` first, then `409 ISSUE_PARENT_NOT_SET` when there is no parent.

## Access, credentials, rate limits and logging

- **Access:** the module's single access check on both issues.
- **Credentials:** GitHub calls use the project owner's integration inside the Integrations module
  only. Paths are built from stored rows.
- **Rate limits:** set and remove count in the `ISSUE_EDIT_RATE_LIMITED` window (weight 1). GitHub
  rate limits follow the per-integration pause.
- **Logging:** ids, operation, status and result kind only. Never a title, body or owner/name.

## Open questions

None.

## Required tests

- Unique index and self-parent refusal `(db)`; every error code in its check order.
- Cycle (direct and indirect), depth and count refusals, and concurrent sets `(db)`.
- Push only when both sides are linked, backfilled when the second links.
- A cross-owner pair is never pushed or removed and reports `local`.
- A conflicting GitHub parent ends in `validation_failed` with no `replace_parent` sent.
- Pull creates, ignores and removes rows as stated, also past the limits; a pending row is left
  alone; a failed issue `GET` removes nothing.
- `sync_failed_reason` never changes the link's `status`.
- `parent` and `subIssueCount` on issue responses, after set, remove and delete.
- The `epic` filter includes nested descendants.
- Cascades on issue delete, project delete and `user.deleted` `(db)`.
- Route access matrix, two-user baseline, and no internal or GitHub id in any response.
- Contract specs for the new GitHub operations, with an opt-in live mode; only the issues sync
  service injects the writer.

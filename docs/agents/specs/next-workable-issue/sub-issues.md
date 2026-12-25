# Next workable issue: Parent and sub-issues

Part of [the hub](specs.md). A Kerghan issue can be a sub-issue of another, mirroring GitHub's
native sub-issues. The next-issue route uses it for its `epic` filter. It follows the shape of the
[#739 spec](../issue-dependencies/specs.md), the other relationship between two issues.

This part is written for **at most one parent per issue**. That is not yet confirmed; see
[Open questions](#open-questions).

## Relationship

- A new table, `issues_sub_issues`: `int` auto-increment `id` (never exposed),
  `parent_issue_id`, `child_issue_id` (logical FKs to `issues.id`), `created_at`, `synced_at`
  (`datetime NULL`), `sync_failed_reason` (`varchar(32) NULL`), with the meanings and values of
  the [#739 table](../issue-dependencies/model.md#issues_dependencies).
- Unique index on (`parent_issue_id`, `child_issue_id`); under the one-parent rule, on
  `child_issue_id` alone.
- **Ownership:** both issues belong to the caller's own projects. Another user's issue answers
  `404`, like a missing one.
- An issue cannot be its own parent.
- **Cascades:** deleting either issue, its project or its user deletes the row in the same
  transaction. Sub-issues of a deleted parent are kept and have no parent.
- A parent's state changes nothing on its sub-issues, and the reverse. No workflow is enforced.

## GitHub sync

Reuses the existing reconcile job, pending marker and triggers, as
[#739's sync](../issue-dependencies/sync.md) does.

- Synced only while **both** issues are linked; otherwise local-only, and pushed once the second
  side is linked.
- Adding or removing a relationship bumps a marker of a linked issue in the same transaction.
  Which side's marker depends on GitHub's endpoints (open).
- A push re-checks that both sides are still linked.
- **Pull:** a GitHub relationship whose other side maps to one of the user's linked Kerghan issues
  is created locally with `synced_at` set; one that maps to none is ignored; a local row with
  `synced_at` set that GitHub no longer lists is removed. A row pending push is left alone.
- **Failure is per relationship:** `sync_failed_reason` never changes the link's `status` and never
  pauses the other synced fields.
- Retries, rate limits and integration selection are those of the
  [module](../../modules/issues/sync.md).
- New operations are added to the Integrations GitHub service (reads) and writer (writes), and the
  [write allowlist](../../modules/issues/security.md#what-the-write-may-send), which today is only
  `title`, `body` and `state`, widens to include them.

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
  [#739 API](../issue-dependencies/api.md#dependency-object).
- The list returns the sub-issues with the same `syncState` fields.
- Errors: `404 NOT_FOUND` (`Issue not found`) for either issue;
  `422 ISSUE_SELF_PARENT`; `409 ISSUE_PARENT_ALREADY_SET` when the issue already has a parent
  (changing it is remove then set); `409 ISSUE_PARENT_NOT_SET` on removing none. Checks run in that
  order.

## Access, credentials, rate limits and logging

- **Access:** the module's single access check on both issues.
- **Credentials:** GitHub calls use the project owner's integration inside the Integrations module
  only. Paths are built from stored rows.
- **Rate limits:** set and remove count in the `ISSUE_EDIT_RATE_LIMITED` window (weight 1). GitHub
  rate limits follow the per-integration pause.
- **Logging:** ids, operation, status and result kind only. Never a title, body or owner/name.

## Open questions

For the parent/sub-issues enhancement (#749):

- [ ] GitHub's sub-issue endpoints: which list and write them, which id they take, and whether an
  issue can have only one parent. A different answer changes the unique index, the API and the
  codes above.
- [ ] The GitHub App permission for those endpoints.
- [ ] Sub-issues across repositories and across owners: what GitHub accepts, and whether Kerghan
  restricts the relationship to match.
- [ ] GitHub's limits on sub-issues per parent and on depth, and Kerghan's own limits.
- [ ] Cycles (`A` parent of `B` parent of `A`): refused or accepted.
- [ ] Which side wins when GitHub has another parent than a local one not yet pushed.
- [ ] Whether the `epic` filter covers direct sub-issues only or every descendant.
- [ ] Whether GitHub's sub-issue changes alter the issue's ETag.

## Required tests

- Unique index and self-parent refusal `(db)`; every error code in its check order.
- Push only when both sides are linked, backfilled when the second links.
- Pull creates, ignores and removes rows as stated; a pending row is left alone.
- `sync_failed_reason` never changes the link's `status`.
- `parent` and `subIssueCount` on issue responses, after set, remove and delete.
- Cascades on issue delete, project delete and `user.deleted` `(db)`.
- Route access matrix, two-user baseline, and no internal or GitHub id in any response.
- Contract specs for the new GitHub operations; only the issues sync service injects the writer.

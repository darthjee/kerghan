# Issues and Projects API — Dependencies

The "blocked by" routes between two Kerghan issues. Back to the [Issues and Projects API](../issues.md) hub. The entity is in [data-model.md](../../../modules/issues/data-model.md#issues_dependencies) and the GitHub sync in [sync.md](../../../modules/issues/sync.md#dependencies).

Analysis only: these routes read and write the relationship itself, and no other route (close, reopen, delete, project deletion) behaves differently because of a dependency.

## Routes

| Action | Route | Body | Success |
|---|---|---|---|
| Blockers | `POST /projects/:projectId/issues/:issueId/blocked-by.json` | none | `200` `{ blockedBy }` |
| Add | `POST /projects/:projectId/issues/:issueId/blocked-by/add.json` | `{ blockingIssueId }` | `200` `{ blockedBy, blockedByCount }` |
| Remove | `POST /projects/:projectId/issues/:issueId/blocked-by/remove.json` | `{ blockingIssueId }` | `200`, as add |
| Blocked issues | `POST /projects/:projectId/issues/:issueId/blocking.json` | none | `200` `{ blocking }` |

- The rules of [every route](../issues.md#every-route) apply (`JwtGuard`, `OriginGuard`, `user-scoped`, `ParseUUIDPipe` on path ids).
- `:issueId` is the blocked issue (in `blocking.json`, the blocker whose dependents are listed). Only the "blocked by" direction is written, as in GitHub's API: there is no `blocking/add.json` or `remove.json`.
- `blockingIssueId` is the public uuid of another issue of the same caller, from any project; never an internal or GitHub id ([exposed identifiers](../issues.md#exposed-identifiers)).
- The picker that chooses it reads the [cross-project title search](issues.md#cross-project-title-search).
- Add and remove return the refreshed blockers, so the caller needs no second read.

## Dependency object

`blockedBy` and `blocking` are arrays, oldest first, of:

```json
{
  "issue": { "id": "<uuid>", "title": "…", "state": "open", "projectId": "<uuid>" },
  "createdAt": "…",
  "syncState": "local",
  "syncFailedReason": null
}
```

`syncState` is derived at read time: `local` (a side is unlinked), `pending` (both linked, not yet confirmed, no failure), `synced` or `failed`. `syncFailedReason` is `retries_exhausted`, `forbidden` or `validation_failed` when `failed`, otherwise `null`.

Every response that returns an issue also carries `blockedByCount` and `blockingCount` ([issue object](issues.md#issue-object)).

## Errors and limits

- **Check order.** Add: project and issue (`404`), blocker (`404`), self (`422 ISSUE_SELF_DEPENDENCY`), duplicate (`409 ISSUE_DEPENDENCY_ALREADY_EXISTS`). Remove: project and issue (`404`), blocker (`404`), pair exists (`409 ISSUE_DEPENDENCY_NOT_FOUND`). A foreign `blockingIssueId` answers the same `404 Issue not found` as a missing one. Messages and `meta` are in the [error catalogue](errors-and-validation.md#error-catalogue).
- Add and remove share the issue edit [rate limit](../../../modules/issues/security.md#request-rate-limits) (weight 1), checked before everything above.

## Required tests

- The routes are in the [access matrix](../issues.md#required-tests): `401` without a session, `OriginGuard`, `X-Skip-Cache`, `user-scoped`, `404` for a foreign or deleted project and issue, `400` for malformed uuids.
- Every error code above, in the stated order, including the two `404` cases sharing one message.
- The `add` and `remove` response shape, and `syncState` for every combination of link states (both unlinked, one linked, both linked and pushed, both linked and failed).
- `blockedByCount` and `blockingCount` on `show.json` and the listing, also right after an add or remove.
- No response contains an internal id, a GitHub id, `user_id` or credential material.

> Folded from spec `docs/agents/specs/issue-dependencies/specs.md` by #742.

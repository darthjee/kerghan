# Issues and Projects API — Parent and sub-issues

The parent/sub-issue routes between two Kerghan issues. Back to the [Issues and Projects API](../issues.md) hub. Full rules are in the [spec](../../../specs/next-workable-issue/sub-issues.md). Analysis only: no other action is ever refused because of a relationship.

| Action | Route | Body | Success |
|---|---|---|---|
| Sub-issues | `POST /projects/:projectId/issues/:issueId/sub-issues.json` | none | `200` `{ subIssues }`, direct only, oldest relationship first |
| Set parent | `POST /projects/:projectId/issues/:issueId/parent/set.json` | `{ parentIssueId }` | `200` `{ issue }`, the sub-issue refreshed |
| Remove parent | `POST /projects/:projectId/issues/:issueId/parent/remove.json` | none | `200` `{ issue }` |

- `:issueId` is the sub-issue of `set`/`remove` and the parent of the list. `parentIssueId` is the public uuid of another issue of the same caller, from any project.
- **Relative object:** `{ id, title, state, projectId, syncState, syncFailedReason }`. `syncState` is derived: `local` (a side is unlinked, or the repository owners differ), `failed`, `synced` or `pending`. `syncFailedReason` is `retries_exhausted`, `forbidden` or `validation_failed` when `failed`, otherwise `null`.
- **On every issue object:** `parent` (a relative object or `null`) and `subIssueCount`.
- **Check order.** Set: project and issue (`404`), parent (`404`), self (`422`), existing parent (`409`), cycle (`422`), depth (`409`, at most 8 ancestors), count (`409`, at most 100 direct sub-issues). Remove: project and issue (`404`), has a parent (`409`). Changing a parent is remove then set. Codes are in the [error catalogue](errors-and-validation.md#error-catalogue).
- Set and remove share the issue edit [rate limit](../../../modules/issues/security.md#request-rate-limits) (weight 1) and bump the sub-issue's pending marker.
- Sync with GitHub is in [sync.md](../../../modules/issues/sync.md#parent-and-sub-issues).

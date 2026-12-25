# Issues and Projects API — Dependencies

The "blocked by" routes between two Kerghan issues. Back to the [Issues and Projects API](../issues.md) hub. Full rules are in the [spec](../../../specs/issue-dependencies/api.md). Analysis only: no other action is ever refused because of a dependency.

| Action | Route | Body | Success |
|---|---|---|---|
| Blockers | `POST /projects/:projectId/issues/:issueId/blocked-by.json` | none | `200` array of dependency objects |
| Add | `POST /projects/:projectId/issues/:issueId/blocked-by/add.json` | `{ blockingIssueId }` | `200`, the refreshed blockers and `blockedByCount` |
| Remove | `POST /projects/:projectId/issues/:issueId/blocked-by/remove.json` | `{ blockingIssueId }` | `200`, as add |
| Blocked issues | `POST /projects/:projectId/issues/:issueId/blocking.json` | none | `200` array of dependency objects |

- `:issueId` is the blocked issue (in `blocking.json`, the blocker whose dependents are listed). `blockingIssueId` is the public uuid of another issue of the same caller, from any project.
- **Dependency object:** `{ issue: { id, title, state, projectId }, createdAt, syncState, syncFailedReason }`. `syncState` is derived: `local` (a side is unlinked), `pending`, `synced` or `failed`. `syncFailedReason` is `retries_exhausted`, `forbidden` or `validation_failed` when `failed`, otherwise `null`.
- **Check order.** Add: project and issue (`404`), blocker (`404`), self (`422`), duplicate (`409`). Remove: project and issue (`404`), blocker (`404`), pair exists (`409`). Codes are in the [error catalogue](errors-and-validation.md#error-catalogue).
- Add and remove share the issue edit [rate limit](../../../modules/issues/security.md#request-rate-limits) (weight 1).
- Sync with GitHub is in [sync.md](../../../modules/issues/sync.md#dependencies).

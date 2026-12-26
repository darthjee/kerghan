# Client methods

Add to `IssuesClient` (all `ApiClient.postJson`, ids through `pathId`):

- `blockedBy(projectId, issueId)` → `{ blockedBy }`; `blocking(projectId, issueId)` → `{ blocking }`.
- `addBlockedBy(projectId, issueId, { blockingIssueId })`, `removeBlockedBy(...)` → `{ blockedBy, blockedByCount }`
  (paths `blocked-by/add.json`, `blocked-by/remove.json`).
- `search({ search, page, perPage })` → `POST /issues/search.json`, `{ issues: [{ id, title, state, projectId,
  projectName }], pagination }` (#755); omit an empty search with `pickDefined`, as `list` does.

If `IssuesClient.js` would pass 300 lines, move the dependency calls to an `IssueDependenciesClient.js`.

Relies on: [api.md](../../../specs/issue-dependencies/api.md#routes), [dependency object](../../../specs/issue-dependencies/api.md#dependency-object).

## Files to Change
- `frontend/assets/js/client/IssuesClient.js` — new methods.
- `frontend/specs/assets/js/client/` — paths, bodies, non-uuid ids.

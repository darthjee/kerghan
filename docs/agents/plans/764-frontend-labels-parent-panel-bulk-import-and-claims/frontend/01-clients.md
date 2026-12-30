# Clients and spec builders

Add the HTTP calls every later step uses. Path ids keep going through `pathId`, and each method
keeps the client contract (`undefined` on an expired session, `ApiError` otherwise).

Relies on: [labels: Editing API](../../../specs/next-workable-issue/labels.md#editing-api),
[sub-issues: API](../../../specs/next-workable-issue/sub-issues.md#api),
[import: Routes](../../../specs/next-workable-issue/import.md#routes),
[next-issue: Release](../../../specs/next-workable-issue/next-issue.md#release).

## Files to Change

- `frontend/assets/js/client/issuePaths.js` (new): move `collectionPath` and `issuePath` out of
  `IssuesClient.js` so the three issue clients share them.
- `frontend/assets/js/client/IssuesClient.js`: `create` and `edit` pass `labels` through
  `pickDefined`; add `release(projectId, issueId)`, posting `{}` (never a `claimId`).
- `frontend/assets/js/client/IssueParentsClient.js` (new): `subIssues`, `setParent` (`{parentIssueId}`)
  and `removeParent`.
- `frontend/assets/js/client/IssueImportClient.js` (new): `start(projectId)`
  (`/issues/import-open`) and `status(projectId)` (`/issues/import-open/status`), both with `{}`.
- `frontend/specs/support/issuesBuilders.js`: `buildIssue` gains `labels: []`, `parent: null`,
  `subIssueCount: 0`, `claim: null`; add `buildRelative` and `buildImport`. Adjust
  `issuesBuildersSpec.js`.
- Specs (new or extended) in `frontend/specs/assets/js/client/`: `IssuesClientSpec.js` (labels sent,
  omitted when undefined, release body), `IssueParentsClientSpec.js`, `IssueImportClientSpec.js`,
  including bad ids sending no request.

# Frontend Plan: labels, parent panel, bulk import and claims

Main plan: [plan.md](plan.md)

## Overview

All work is under `frontend/`. Step 1 (clients and spec builders) comes first; steps 2 to 6 all
rely on it and not on each other, apart from sharing files (`IssuePageHelper.jsx`,
`IssuesTableHelper.jsx`).

## Context

Spec: [Next workable issue](docs/agents/specs/next-workable-issue/specs.md)
Spec revision: `sha256:afb4d8df3e8d30575a221522e88bd7d38b104e5c01398d96a70a298277b9ab9c`
The spec wins on technical detail; the issue on scope.

The backend is merged and was read to confirm these contracts:

| Contract | Shape |
| --- | --- |
| Issue object and listing rows | add `labels: string[]` (ordered), `parent: {id, title, state, projectId, syncState, syncFailedReason} \| null`, `subIssueCount`, `claim: {expiresAt} \| null` |
| `create.json` / `edit.json` | accept `labels`; on edit it replaces the set, `null` is rejected |
| `.../sub-issues.json` | `{subIssues: [...]}`, flat entries shaped like `parent` |
| `.../parent/set.json` (`{parentIssueId}`), `.../parent/remove.json` | `{issue}` |
| `.../release.json` | body `{}` (optional `claimId`); answers the bare issue object, not `{issue}` |
| `.../issues/import-open.json` | `202` or `200`, `{import}` |
| `.../issues/import-open/status.json` | `{import}`, `null` when never imported |
| `import` | `{state: running\|done\|failed, imported, skipped, capReached, failureReason, retryAt, startedAt, finishedAt}` |
| Project `refresh.json` | `{enqueued, skippedFresh, import}` |
| Attach confirmation | `meta.differences` may include `labels` |
| Link | `state: sync_failed`, `reason: validation_failed` |

## Steps

1. [Clients and spec builders](frontend/01-clients.md)
2. [Label display, link panel and attach warning](frontend/02-label-display.md)
3. [Label editing in the forms](frontend/03-label-forms.md)
4. [Parent and sub-issues panel](frontend/04-parent-panel.md)
5. [Claims](frontend/05-claims.md)
6. [Bulk import](frontend/06-bulk-import.md)

## CI Checks

From `.circleci/config.yml`, for `frontend/`:

- `jasmine` (tests with coverage): `docker-compose run --rm kerghan_fe yarn coverage`
- `frontend-checks` (lint): `docker-compose run --rm kerghan_fe yarn lint`

## Notes

- **No docs in this PR.** `docs/agents/contributing.md` does not require module docs to change with
  the code (its Definition of Done lists none for this; its Documentation section only constrains
  what docs say). The spec's fold map moves `frontend.md` into `docs/agents/modules/issues/frontend*`
  as a separate task.
- **Static specs.** `projects/securityStaticSpec.js` rejects the words
  `integration|credential|secret|token` in `resources/projects/`; see step 6. The Issues one does
  the same under `resources/issues/`. `noGithubApiSpec.js` forbids the GitHub API host. No new code
  may use `dangerouslySetInnerHTML` or web storage.
- **File size.** `IssuesClient.js` (234 lines) would pass 300 with every new method, hence the new
  client files. `LinkPanelController.js` is at 300 lines and must not grow.
- **Existing error map.** The parent codes show the API's own message through
  `ProjectErrorMessages.describe`, and `ISSUE_EDIT_RATE_LIMITED` and `ISSUE_LINK_RATE_LIMITED`
  already drive the countdown. No new describer is needed.
- **Pulled labels beyond the input limits.** The backend validates the whole set sent by
  `edit.json`, while names pulled from GitHub are stored unchecked. An issue holding a pulled name
  over 50 code points, `.` or `..` answers `400` to a label save until that label is removed. The UI
  validates only newly added names and shows the API's `400` on the form.
- "Changes are sent to GitHub issue #N" already covers labels; its text does not change.

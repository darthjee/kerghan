# Next workable issue: Frontend

Part of [the hub](specs.md). Additions to the existing
[screens](../../modules/issues/frontend/screens-and-flows.md). There is no screen for
`next.json`: it is used through the API.

## Labels

- The issue page and the project issue list show each issue's labels as plain text badges. No
  GitHub colors, since only names are stored.
- The new and edit forms get a labels input: type a name and add it, remove a badge. Save sends
  `labels` as the full set, only when it changed.
- The input enforces the [input limits](labels.md#limits-and-errors): at most 50 code points per
  name and 100 labels per issue, no `.` or `..`, and no duplicate by `labelKey`.
- On a linked issue the existing "Changes are sent to GitHub issue #N" note covers labels.
- The attach confirmation names "labels" when it is among the differences.
- The [link panel](../../modules/issues/frontend/linking-and-sync.md#link-and-sync-states) gains
  `sync_failed` with reason `validation_failed`: badge **Sync failed**, message "GitHub rejected a
  label on this issue. Remove it and retry the sync.", actions Retry sync and Unlink.

## Parent and sub-issues

- The issue page gets a panel with the parent (title link, state, sync badge, Remove) and the
  sub-issues (read-only rows).
- "Set parent" uses the existing `POST /issues/search.json` picker, with the pattern of
  [#739's](../issue-dependencies/frontend.md#issue-page-the-blocked-by-panel): the caller's own
  issues, debounced, out-of-order answers ignored, the issue itself excluded.
- `ISSUE_PARENT_NOT_SET` on Remove counts as done. Other refusals show inline, including
  `ISSUE_PARENT_CYCLE`, `ISSUE_PARENT_DEPTH_EXCEEDED` and `ISSUE_SUB_ISSUES_LIMIT_REACHED`, and
  the rate limit shows the existing countdown.
- The sync badge shows the `failed` state of the relationship.

## Bulk import

- The project page gets "Import open issues", next to "Import from GitHub", only when the project
  has a repository.
- While a run is going the button shows the running state and is disabled, and the page polls the
  [status route](import.md#routes) until the run ends. Opening the page reads the status once, so a
  run already going is shown.
- The page shows the imported and skipped counts, that the issue cap was reached, and the failure
  reason (with the retry time when rate limited).
- A project refresh shows the same state, from the `import` of its response.
- Request refusals use the existing error map.

## Claims

- An issue with an unexpired claim shows "Claimed until <time>" on its page and a "Claimed" badge in
  the list.
- The issue page offers "Release", which sends no `claimId`, with `ISSUE_NOT_CLAIMED` treated as
  done.
- A claim disables no other action.

## Security

The module's static rules apply ([security](../../modules/issues/security.md#github-and-user-content),
[S1 to S5](../../modules/issues/frontend/decisions.md#performance-and-security)): label names and
titles render as text, no `dangerouslySetInnerHTML`, no credential or internal id on screen, ids
from the hash checked as uuids.

## Required tests

Client, controller and render layers, as in [testing](../../modules/issues/testing.md#frontend-tests).

- Labels shown on the page and list; add, remove, unchanged save and validation in the forms.
- The `validation_failed` panel message and its actions.
- Parent panel: set, remove, picker rules, each error, the `failed` badge, empty state.
- Bulk import button visibility, running state, status polling, counts, cap, failures and request
  errors, also after a refresh.
- Claim badge and time, release without a `claimId`, and `ISSUE_NOT_CLAIMED` as done.
- Label names with markup render as text.

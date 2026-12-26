# Lists, loading and Remove

`DependencyPanel` with `DependencyPanelController` and `DependencyPanelHelper`, plus a small presenter for the
`syncState` labels (`synced` Synced, `pending` Pending, `local` Local only, `failed` Sync failed), looked up in a `Map`.

- Load both lists independently of the issue. Failure: inline error with Retry; `404`: `onNotFound`.
  Ignore stale answers and answers after `dispose()`; an `undefined` answer changes nothing.
- Rows: title (link via `ProjectPaths.issue`, plain text if either id fails `isUuid`), `IssueStateBadge`, sync badge.
  Remove on "Blocked by" only, no confirmation.
- "No dependencies." when both are empty; "None." when only one is. Notice "Blocked by N open issue(s)." for open
  blockers, hidden at zero.
- Remove: one write at a time (shared with Add); adopt the response. `ISSUE_DEPENDENCY_NOT_FOUND`: drop the row
  silently. `404`: inline "not found" and re-read. `ISSUE_EDIT_RATE_LIMITED`: `useRateLimitCountdown`, disabling
  Add and Remove. Messages through `ProjectErrorMessages.describe`.
- Re-read on window focus (`useFocusReread`) and when `Boolean(issue.link)` changes. No polling.

Relies on: [frontend.md](../../../specs/issue-dependencies/frontend.md#issue-page-the-blocked-by-panel), [error handling](../../../specs/issue-dependencies/frontend.md#error-handling).

## Files to Change
- `frontend/assets/js/components/resources/issues/dependencies/` — new panel, controller, helper, presenter.
- `frontend/specs/assets/js/components/resources/issues/dependencies/` — render and controller specs.

# Add picker

`DependencyPicker` with its controller and helper, opened inline by "Add a dependency", following `RepositoryPicker`.

- 300 ms debounce, `perPage` 20, stale answers ignored, `dispose()` clears the timer; empty search lists the newest.
- Rows: title, state badge, project name. Filter out this issue and listed blockers; none left: "No matching issues."
- Pick calls `addBlockedBy` through the panel controller, which adopts the response.
- Errors inline on the picker: `ISSUE_DEPENDENCY_ALREADY_EXISTS` shows "Already in this list" and re-reads;
  `ISSUE_SELF_DEPENDENCY` shows its message; `404` shows "not found" and re-reads; rate limit shows the countdown.

Relies on: [frontend.md](../../../specs/issue-dependencies/frontend.md#issue-page-the-blocked-by-panel), [error handling](../../../specs/issue-dependencies/frontend.md#error-handling).

## Files to Change
- `frontend/assets/js/components/resources/issues/dependencies/` — picker files.
- `frontend/specs/assets/js/components/resources/issues/dependencies/` — debounce, ordering, exclusion, errors.

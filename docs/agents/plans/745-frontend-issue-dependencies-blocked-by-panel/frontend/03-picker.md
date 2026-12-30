# Add picker

`IssuePicker` with its controller and helper, opened inline by "Add a dependency", following `RepositoryPicker`.

- Keep the search picker generic and reusable (#764 reuses it for "Set parent"): the pick action, the excluded
  ids and the pick-error mapping are passed in by the caller; nothing in the picker knows about dependencies.
  `DependencyPanel` supplies the dependency behaviour below.
- 300 ms debounce, `perPage` 20, stale answers ignored, `dispose()` clears the timer; empty search lists the newest.
- Rows: title, state badge, project name. Filter out this issue and listed blockers; none left: "No matching issues."
- Pick calls `addBlockedBy` through the panel controller, which adopts the response.
- Errors inline on the picker: `ISSUE_DEPENDENCY_ALREADY_EXISTS` shows "Already in this list" and re-reads;
  `ISSUE_SELF_DEPENDENCY` shows its message; `404` shows "not found" and re-reads; rate limit shows the countdown.

Relies on: [frontend.md](../../../specs/issue-dependencies/frontend.md#issue-page-the-blocked-by-panel), [error handling](../../../specs/issue-dependencies/frontend.md#error-handling).

## Files to Change
- `frontend/assets/js/components/resources/issues/picker/` — generic issue picker files.
- `frontend/assets/js/components/resources/issues/dependencies/` — dependency wiring of the picker.
- `frontend/specs/assets/js/components/resources/issues/{picker,dependencies}/` — debounce, ordering, exclusion, errors.

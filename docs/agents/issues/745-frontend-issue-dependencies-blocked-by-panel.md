# Issue: Frontend: issue dependencies ("Blocked by" panel)

**Spec hub:** [docs/agents/specs/issue-dependencies/specs.md](docs/agents/specs/issue-dependencies/specs.md)

## Description
Kerghan issues can declare that they are blocked by another Kerghan issue, mirroring GitHub's own
issue-dependencies relationship, and that relationship stays synced with GitHub for issues linked
on both sides.

This issue implements part of the spec for #741. The spec hub is the path in this issue's
`**Spec hub:**` pointer. The hub is the technical source of truth: where it and this issue
disagree on technical detail, the hub wins.

**Implements:** [frontend.md](docs/agents/specs/issue-dependencies/frontend.md)

## Problem
The backend (#744) already stores and serves dependencies, but the issue page shows none of them: a user cannot see what blocks an issue, what it blocks, or whether that is synced with GitHub, and cannot add or remove a dependency.

## Expected Behavior
- The panel renders both lists, every `syncState` badge, the open-blocker notice line, and the
  empty state.
- Add: the picker's search (debounced, out-of-order answers ignored, self and already-listed issues
  excluded), successful add refreshes in place from the response, `ISSUE_DEPENDENCY_ALREADY_EXISTS`
  and 404 shown inline.
- Remove: no confirmation, row removal, `ISSUE_DEPENDENCY_NOT_FOUND` treated as done.
- `ISSUE_EDIT_RATE_LIMITED` countdown shown on both Add and Remove.
- Close/Reopen/Delete behavior is unchanged by any dependency state (a static assertion that no new
  disabled/warning state was introduced on those actions).
- No `dangerouslySetInnerHTML`; the other issue's title is rendered as text.
- No new column on the project issue list (`blockedByCount`/`blockingCount` exist on the object but
  are not rendered in the list).

## Solution
- Add the "Blocked by" panel to the issue page, right after the existing link panel: two lists
  (Blocked by / Blocking) read from `blocked-by.json`/`blocking.json` on page load, each row showing
  the other issue's title (cross-project link when applicable), its Open/Closed badge, and a sync
  badge (`Synced`/`Pending`/`Local only`/`Sync failed`) derived from `syncState`.
- Add the open-blocker notice line ("Blocked by N open issue(s)."), the Remove action on the
  "Blocked by" list only (no confirmation), and the empty state ("No dependencies.").
- Add the "Add a dependency" search picker (debounced, out-of-order answers ignored, excludes this
  issue and anything already listed), searching through `issues/search.json` (#755) and calling `blocked-by/add.json` and refreshing in place from
  the response.
- Add inline error handling: `ISSUE_SELF_DEPENDENCY`, `ISSUE_DEPENDENCY_ALREADY_EXISTS`,
  `ISSUE_DEPENDENCY_NOT_FOUND` (treated as done on Remove), generic 404, and the
  `ISSUE_EDIT_RATE_LIMITED` countdown on both Add and Remove.

### Scope

- In: the panel, the picker and their error states.
- Out: the search route (#755), any list column or badge (the hub's intro mentions a list badge, but its
  detailed section says no new column; the latter wins), enforcement on Close/Reopen/Delete, a retry/fix action
  for `failed`/`local` edges, and Remove on the "Blocking" list.

### Design

- A self-contained panel component with its own controller and rendering helper, following `LinkPanel`; the new
  calls go in `IssuesClient`.
- The picker is inline (opened by the button), not a modal, following `RepositoryPicker`: 300 ms debounce,
  `perPage` 20, stale answers ignored, an empty search shows the newest issues.
- Picker rows show title, Open/Closed badge and project name. This issue and already-listed ones are filtered
  client-side; with nothing left it shows "No matching issues."
- List rows link with `ProjectPaths.issue(projectId, issueId)`. The dependency object has no project name, so rows
  don't show one. A non-uuid id renders the title as plain text.

### Edge cases

- The two lists load independently of the issue: a load failure shows an inline error with Retry inside the panel
  and does not block the page. A `404` there means the issue is gone ("Issue not found").
- "No dependencies." only when both loaded lists are empty; if just one is empty, it shows "None."
- The notice counts the "Blocked by" entries whose issue is `open`; hidden at zero.
- One write at a time: a second Add or Remove is ignored while one is in flight.
- Add `409` already exists: show "Already in this list" and re-read the list.
- Remove `409` not found: drop the row, no error.
- `404` on Add or Remove: show "not found" inline and re-read the lists (a `404` on that re-read means this issue
  is gone).
- The rate limit is one shared bucket, so the countdown disables both Add and Remove.
- Freshness: no polling. Re-read the lists on window focus (throttled to 30 s, as the issue page does) and when the
  issue's link appears or disappears, since `syncState` depends on it. Add and Remove use their response.

### Backward compatibility

Additive only: the link panel, body and actions are unchanged.

### Testing

Jasmine specs in the module's three layers (client, controller, render), run through `docker-compose`, covering the
acceptance criteria and the edge cases above.

### Performance and security

- Two extra reads per issue page view; one search request per debounced keystroke.
- Titles and project names render as React text; ids are validated as uuids before building paths or links.

### Dependencies

Blocked by the backend issue of this split ("Backend: issue dependencies (model, API, sync)", #744, done) —
this panel calls the `blocked-by.json`/`blocking.json`/`blocked-by/add.json`/`blocked-by/remove.json`
routes that issue adds.

Blocked by #755 (cross-project issue title search), which the picker calls.

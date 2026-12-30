# Parent and sub-issues panel

A panel on the issue page with the parent (title link, state, sync badge, Remove) and read-only
sub-issue rows, following the "Blocked by" panel (`issues/dependencies/`). "Set parent" reuses
`IssuePicker` and is offered only when there is no parent.

Relies on: [frontend: Parent and sub-issues](../../../specs/next-workable-issue/frontend.md#parent-and-sub-issues),
[sub-issues: API](../../../specs/next-workable-issue/sub-issues.md#api),
[sub-issues: Errors](../../../specs/next-workable-issue/sub-issues.md#errors).

## Files to Change

- `issues/parent/ParentPanel.jsx` (new): state, countdown, focus re-read; re-reads the sub-issues
  on mount and when the issue gains or loses its link. Props `projectId`, `issue`,
  `onIssueChange`, `onNotFound`.
- `issues/parent/ParentPanelController.js` (new): one write at a time, stale and post-dispose
  answers ignored, `undefined` changes nothing.
  - `load`: sub-issues; `404` calls `onNotFound`; load error with Retry.
  - `set`: adopt `answer.issue`; `ISSUE_PARENT_ALREADY_SET` re-reads the issue and shows the message
    in the panel; a `404` re-reads the issue (gone: `onNotFound`; else the picker shows the error,
    since the picked parent is what is missing); other refusals are thrown to the picker.
  - `remove`: adopt `answer.issue`; `ISSUE_PARENT_NOT_SET` counts as done (`parent: null`); other
    errors inline; a rate limit starts the countdown.
- `issues/parent/ParentPanelHelper.jsx` (new): parent and sub-issue rows through the existing
  `DependencyRow` (pass `{issue: entry, syncState: entry.syncState}`), whose badge already covers
  `failed`; empty state "No parent or sub-issues."; picker with `excludedIds: [issue.id]` and
  `describePickError: ProjectErrorMessages.describe`.
- `issues/pages/show/IssuePageHelper.jsx`: render `<ParentPanel key={issue.id} ...>` above the
  dependency panel.
- Specs: `parent/ParentPanelSpec.js`, `ParentPanelControllerSpec.js`, `ParentPanelHelperSpec.js`
  (set, remove, excluded self, each error including cycle, depth and sub-issue limit, `failed`
  badge, empty state, markup title as text); `IssuePageHelperSpec.js`; the `parent/` folder in
  `issues/securityStaticSpec.js`. Debounce and out-of-order answers are already covered by the
  picker's specs.

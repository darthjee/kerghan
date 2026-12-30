# Label display, link panel and attach warning

Show labels as plain text badges (no colors) on the issue page and the list, and cover the new
link failure and attach difference.

Relies on: [frontend: Labels](../../../specs/next-workable-issue/frontend.md#labels),
[frontend: Security](../../../specs/next-workable-issue/frontend.md#security),
[labels: Writes and unknown labels](../../../specs/next-workable-issue/labels.md#unknown-labels-and-weak-credentials).

## Files to Change

- `frontend/assets/js/components/resources/issues/labels/IssueLabels.jsx` (new): badges from
  `labels`, names as React text with `overflowWrap: 'anywhere'`; returns `null` when empty.
- `issues/pages/show/IssueHeaderHelper.jsx`: render `IssueLabels` under the title.
- `issues/list/helpers/IssuesTableHelper.jsx`: render `IssueLabels` in the title cell.
- `issues/link/linkStatePresenter.js`: add `sync_failed/validation_failed` with the message
  "GitHub rejected a label on this issue. Remove it and retry the sync." The badge (Sync failed)
  and the actions (Retry sync, Unlink) come from the existing `sync_failed` handling; assert both.
- `issues/link/modals/attachWarning.js`: add `labels` to `FIELD_NAMES`, after `state`.
- Specs: `IssueLabelsSpec.js` (new), `IssueHeaderHelperSpec.js`, `IssuesTableHelperSpec.js`,
  `linkStatePresenterSpec.js`, `LinkPanelHelperSpec.js`, `attachWarningSpec.js`, and in
  `issues/securityStaticSpec.js` a markup label name (`<b>x</b>`) rendering escaped, plus the
  `labels/` folder in the files-found check.

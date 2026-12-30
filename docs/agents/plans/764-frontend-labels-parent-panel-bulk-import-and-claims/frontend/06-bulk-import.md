# Bulk import

"Import open issues" next to "Import from GitHub" (only with a repository), with a running state,
status polling and results, also after "Refresh project".

Relies on: [frontend: Bulk import](../../../specs/next-workable-issue/frontend.md#bulk-import),
[import: Routes](../../../specs/next-workable-issue/import.md#routes),
[import: Execution](../../../specs/next-workable-issue/import.md#execution),
[import: Project refresh](../../../specs/next-workable-issue/import.md#project-refresh).

## Files to Change

Paths are under `frontend/assets/js/components/resources/projects/`.

- `pages/show/ProjectImportController.js` (new), with injected client and timers:
  - `load` reads the status once when the page opens (only with a repository).
  - `start` adopts `{import}` from `202` or `200`; ignored while a call or a run is going.
  - `adopt(view)` (`null` ignored) stores the view; while `running`, one pending timer re-reads the
    status (every 3 s); when a run goes from `running` to ended, call `onReloadList` once.
  - A status failure retries at the next tick; a `404` stops and re-reads the project; `undefined`
    stops. `dispose` clears the timer and ignores late answers.
  - Start refusals go through `ProjectErrorMessages.describe`; `PROJECT_HAS_NO_REPOSITORY`,
    `PROJECT_REPOSITORY_UNAVAILABLE` and `404` also re-read the project.
- `pages/show/ProjectRefreshController.js`: hand `answer.import` to a new `onImportState` handler
  (the import controller's `adopt`).
- `pages/show/ProjectImportStatus.jsx` (new): returns `null` without a state; imported and skipped
  counts; the cap notice when `capReached`; for `failed`, the reason and, with `retryAt`, the local
  retry time.
- `pages/show/importFailureMessages.js` (new): a `Map` for `rate_limited`, `credential_unusable`,
  `github_unavailable`, `repository_unavailable`, `repository_changed`, `interrupted`, with a
  generic fallback.
- `pages/show/ProjectHeader.jsx`: wire the controller, its state, error and countdown.
- `pages/show/ProjectHeaderHelper.jsx`: the button (disabled and "Importing…" while running, the
  countdown label when rate limited), the status component and the start error.
- Specs under `frontend/specs/`: `ProjectImportControllerSpec.js`, `ProjectImportStatusSpec.js`,
  `importFailureMessagesSpec.js` (new); `ProjectRefreshControllerSpec.js`, `ProjectHeaderSpec.js`,
  `ProjectHeaderHelperSpec.js` (visibility, running, polling, counts, cap, each failure, request
  errors, after a refresh). `projects/securityStaticSpec.js`: add `importFailureMessages.js` to the
  files allowed to say "credential", beside `errorMessages.js`.

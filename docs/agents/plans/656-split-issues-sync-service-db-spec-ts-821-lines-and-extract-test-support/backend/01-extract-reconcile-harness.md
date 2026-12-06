# Extract the reconcile harness

Create `backend/src/issues/tests/support/reconcile-harness.ts` (300 lines or less) holding what every split file needs:

- The dates `EARLIER`, `TM`, `LATER`, `PUT_AT` as exported constants.
- A function (e.g. `useReconcileHarness()`) that, called at the top of a `describe`, registers `beforeAll` (`buildIssuesDbHarness()`, `harness.get(IssuesSyncService)`) and `afterAll` (`harness.close()`), and returns an object whose members read the harness lazily (getters or functions), since the harness only exists after `beforeAll`:
  - `harness`, `service`
  - `world(options?)` → `buildSyncWorld(harness, options)`
  - `run(w, lastAttempt = false)` → `service.reconcile(w.linkId, { lastAttempt })`
  - `state(w)` → `readState(harness, w)`
  - `calls()`, `puts()` (the `updateIssue` calls)
  - `scriptPut(updatedAt = PUT_AT)` → the `updateIssue` script of `SYNC_INTEGRATION` / `SYNC_NUMBER` with `githubIssue({ number: SYNC_NUMBER, updatedAt })`

Keep the behaviour of each helper identical to the current closures. Do not grow `sync-fixture.ts` unless it stays at 300 lines or less; a separate file is preferred.

## Files to Change
- `backend/src/issues/tests/support/reconcile-harness.ts` — new shared harness and helpers.

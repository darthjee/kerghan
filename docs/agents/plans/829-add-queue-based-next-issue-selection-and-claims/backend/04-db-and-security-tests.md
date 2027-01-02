# DB-backed, race and security tests

The existing repository-only specs stay unmodified and must pass.

New route db-spec (kept separate from `issue-next.routes.db-spec.ts`):

- Queue order across several projects and a project without a repository, differing from repository ordering.
- Closed, blocked (also by an issue outside the queue) and claimed entries are skipped, keep their positions and are counted.
- `labels`, `excludeLabels`, `epic` (queued epic excluded) and `repository` narrow without reordering; a valid repository with no queued entry, and an empty queue, answer `200` with `issue: null`.
- A missing and another user's queue give the same status, code and message, and claim nothing; another user cannot claim through the queue.
- The `404` precedence (queue, repository, epic) and the shared rate-limit window, with `429` before the queue lookup.

New race db-spec under `tests/races/` (use `until` and `lockWaiterOn`):

- Two claims on one queue; claims through two queues sharing an issue; a queue claim against a repository claim. Never the same issue.
- A queue claim against project deletion and against issue deletion, in both orders: no orphan claim, no deadlock.
- A candidate closed while the claim waits for its lock is passed over.
- A queue deleted after resolution answers empty, not `500`.

Security: run queue selection, including its refusals, through the content canary (queue name and issue content never logged).

Relies on:
- [Required tests (next issue)](../../../specs/issue-queues/next-issue.md#required-tests)
- [Required tests (security)](../../../specs/issue-queues/security.md#required-tests)
- [Required tests (data model)](../../../specs/issue-queues/data-model.md#required-tests)

## Files to Change
- `backend/src/issues/tests/issue-next.queue.routes.db-spec.ts` (new)
- `backend/src/issues/tests/races/issue-next.queue.race.db-spec.ts` (new)
- `backend/src/issues/tests/issues-content-canary.db-spec.ts`

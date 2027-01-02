# Selection and claims

Branch `IssueNextService.next` on `input.queue`. The repository-only path keeps its calls and order.

Queue path, in this order:

1. Rate limit (the same window).
2. `access.findOwnQueue(userId, input.queue)`.
3. If `repository` is sent, `#findProject` (`404 Project not found`).
4. In one `READ COMMITTED` transaction:
   - With `claim`, first `lockLiveProjects`. Without it, take no lock.
   - With `claim` and `repository`, re-read the project with `findLiveById` and answer `404` if it was deleted or moved to another repository.
   - Resolve the `epic` (`404 Issue not found`).
   - Pick, count, then claim, as today.

- `lockLiveProjects` returns the locked ids (`Promise<number[]>`; existing callers ignore it). With `claim`, they are the queue scope's `projectIds`, or only the requested project. Without `claim`, `projectIds` is the requested project or `null`.
- `#pick` is reused: lock the issue with `lockById`, recheck with `findWorkable(criteria, issueId)`, and pass over one that no longer qualifies (closed, claimed, blocked, removed from the queue or deleted). Without a lock, an issue that vanished between the two reads moves on to the next instead of answering `null`.
- No queue lock. A queue deleted after step 2 yields an empty result.
- Nothing new is logged. Keep the file under 300 lines and complexity under 10; split the queue preparation into private methods.
- Tests: a new unit spec with test doubles covering check order, no locks without `claim`, project locks before selection with it, the `404`s, and an unchanged repository path.

Relies on:
- [Claims](../../../specs/issue-queues/next-issue.md#claims)
- [Rate limit](../../../specs/issue-queues/next-issue.md#rate-limit)
- [Concurrency and lock order](../../../specs/issue-queues/data-model.md#concurrency-and-lock-order)
- [Non-disclosure](../../../specs/issue-queues/security.md#non-disclosure)

## Files to Change
- `backend/src/issues/issue-next.service.ts`
- `backend/src/issues/issues-access.ts`
- `backend/src/issues/tests/issue-next.service.spec.ts` (new)
- `backend/src/issues/tests/issues-access.spec.ts` or `issues-access.db-spec.ts` (returned ids)

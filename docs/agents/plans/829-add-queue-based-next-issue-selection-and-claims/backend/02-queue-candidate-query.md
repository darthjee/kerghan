# Queue candidate query

Give `IssueNextQuery` a second scope while the repository query stays the same.

- Replace `NextCriteria.projectId` with a union: a project scope `{ projectId }`, or a queue scope `{ userId, queueId, projectIds: number[] | null }`.
- Queue scope: start from `IssuesAccess.ownIssuesQuery(userId, manager)` (inject `IssuesAccess`), inner join `IssueQueueEntry` on `entry.issue_id = issue.id`, then narrow `entry.queue_id` with `andWhere` only, since `where` would drop the owner predicate. With `projectIds`, add `issue.project_id IN (0, ...ids)`.
- State, labels, excluded labels, `epic`, `BLOCKED` and `CLAIMED` are shared by both scopes, and the shared conditions use `andWhere`.
- Ordering: queue scope orders by `entry.position ASC` only; project scope keeps `#ordered`. Use named constants and bound parameters.
- `leftOut` then counts the filtered queue candidates with the same precedence.

Relies on:
- [Candidates and filters](../../../specs/issue-queues/next-issue.md#candidates-and-filters)
- [Ordering and response](../../../specs/issue-queues/next-issue.md#ordering-and-response)
- [Performance](../../../specs/issue-queues/next-issue.md#performance)
- [Ownership](../../../specs/issue-queues/security.md#ownership)

## Files to Change
- `backend/src/issues/issue-next-query.ts`

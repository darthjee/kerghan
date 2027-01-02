# Queue reads and response shapes

Add the read side: one page of queues (ordered by `name`, then id) with one grouped `entryCount`
query and, with `issueId`, one query for `contains`; one page of entries by `position`; all issue
ids in queue order. Entry and id reads join through `IssuesAccess.ownIssuesQuery`, so only issues
of the caller's live projects are returned. An entry page loads its issues as listing rows (no
`body`) with their project's uuid and name, then calls `IssuePresenter.listing` once, so the query
count does not depend on the page size. Reads write and enqueue nothing. Response builders copy
every field explicitly (public uuids only). Queue lookups go through `findOwnQueue`, and
`issueId` through `findOwnIssue`; the queue listing's `WHERE user_id` is its own scope, as in
the projects listing.

Relies on: [objects](../../../specs/issue-queues/api.md#objects),
[listings](../../../specs/issue-queues/api.md#listings),
[ownership](../../../specs/issue-queues/security.md#ownership)

## Files to Change

- `backend/src/issues/issue-queue-read-store.ts` (new): queue page, grouped counts, `contains`,
  entry page, ordered issue uuids; named SQL constants or bound query builder parameters.
- `backend/src/issues/issue-queue-response.ts` (new): queue, entry, listing and id-list shapes.
- `backend/src/issues/issue-queue-entry-presenter.ts` (new): entry rows to wire entries through
  `IssuePresenter`, used by the entry listing and by add.

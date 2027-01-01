# Issue queues — Next issue by queue

The `queue` field of `POST /issues/next.json`. Back to the [spec hub](specs.md).

Everything in [Next issue and claims](../../backend/routes/issues/next-issue.md) holds unless
this page changes it. A request without `queue` keeps today's validation, filtering, ordering,
locking and response.

## Request

| Field | Rule with `queue` absent | Rule with `queue` present |
|---|---|---|
| `queue` | | Optional uuid of one of the caller's queues. `null` is rejected. |
| `repository` | Required, as today. | Optional, same format and resolution. |
| `priorityLabels` | As today. | A non-empty array answers `400 VALIDATION_FAILED`. An empty array equals an omitted one. |
| `labels`, `excludeLabels`, `epic`, `claim` | As today. | Unchanged. |

Order of checks: DTO validation (`400`), the next-issue rate limit (`429`), the queue
(`404 Queue not found`), the repository (`404 Project not found`), the `epic`
(`404 Issue not found`).

## Candidates and filters

- The candidates are the queue's entries whose issue belongs to a live project of the caller and
  passes today's candidate rule (open, `labels`, `excludeLabels`, `epic`).
- `repository` narrows them to the caller's project on it. An unknown repository, or one without
  a project of the caller, is `404` as today; a valid one with no entry in the queue answers an
  empty success.
- `epic` keeps every descendant; only descendants that are in the queue are candidates. The epic
  issue itself is not one, even when queued.
- Filters narrow the queue and never change its order.

## Ordering and response

- The first workable candidate by `position` ascending. Blocked and claimed entries are skipped
  and keep their position; so are closed ones.
- The response shape is unchanged. `blockedCount` and `claimedCount` count the filtered queue
  candidates left out, with today's precedence.
- An empty queue, or none workable, answers `200` with `issue: null`.
- Nothing calls GitHub.

## Claims

- A claim belongs to the issue. The same claim table, lease, release and renewal apply; there is
  no claim per queue.
- **Without `claim`** no lock is taken; the answer reflects the order at read time.
- **With `claim`**, in one `READ COMMITTED` transaction: lock the caller's live projects in
  ascending id order (`IssuesAccess.lockLiveProjects`), select the first workable candidate, lock
  that issue row, check again that it is still a workable candidate, then write the claim. One
  that stopped qualifying is passed over for the next.
- Locking every live project, not only the chosen issue's, keeps one lock order when a queue
  spans projects, and serializes with project and issue deletion.
- The repository path already locks the project, then the issue, and checks again. Both paths
  therefore meet on the same locks, so two requests never claim the same issue, through any mix
  of queues and repositories.
- No queue lock is taken. A concurrent reorder, add or remove falls before or after the
  selection.
- A queue deleted after it was resolved answers an empty result at worst, never a `500`.

## Rate limit

The existing `next.json` window counts queue and repository requests together. No new variable.

## Performance

Selection is bounded by the 5,000-entry cap and reads the queue through
(`queue_id`, `position`) and issues by primary key. No ranking is stored.

## Required tests

- Validation: `repository` required without `queue`, optional with it; `null` and malformed
  `queue` `400`; non-empty `priorityLabels` with `queue` `400`, empty accepted `(unit)`.
- Another user's queue and a missing one answer the same `404`.
- Queue order is the answer order, across several projects and a project without a repository,
  and differs from the repository ordering `(db)`.
- Closed, blocked (also by an issue outside the queue) and claimed entries are skipped and keep
  their position; counts cover the filtered candidates `(db)`.
- `labels`, `excludeLabels`, `epic` and `repository` intersect the queue without reordering it;
  a repository with no entry in the queue answers an empty success `(db)`.
- Empty queue answers `issue: null` with zero counts.
- Races `(db)`: two queue claims of one queue, claims through two queues sharing an issue, and a
  queue claim against a repository claim never return the same issue; a queue claim against
  project and issue deletion leaves no orphan claim and does not deadlock.
- The existing repository-only specs pass unchanged.

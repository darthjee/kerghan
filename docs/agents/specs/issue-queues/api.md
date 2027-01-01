# Issue queues — API

Queue and entry routes. Back to the [spec hub](specs.md). Selection is in
[next-issue.md](next-issue.md).

Every route follows the Issues
[route rules](../../backend/routes/issues.md#every-route): `POST`, ending in `.json`, reads
included; `JwtGuard`; `OriginGuard`; `user-scoped` with `X-Skip-Cache` and `no-store`; never
warmed by Navi; ids are uuids checked with `ParseUUIDPipe`; thin controllers; the standard error
shape.

## Routes

| Action | Route | Body | Success |
|---|---|---|---|
| List queues | `POST /queues/mine.json` | `{ page?, perPage?, issueId? }` | `200` `{ queues, pagination }` |
| Create | `POST /queues/create.json` | `{ name }` | `201` queue |
| Show | `POST /queues/:queueId/show.json` | none | `200` queue |
| Rename | `POST /queues/:queueId/edit.json` | `{ name }` | `200` queue |
| Delete | `POST /queues/:queueId/delete.json` | none | `200` `{}` |
| List entries | `POST /queues/:queueId/entries.json` | `{ page?, perPage? }` | `200` `{ entries, pagination }` |
| All issue ids | `POST /queues/:queueId/entries/ids.json` | none | `200` `{ issueIds }` |
| Add | `POST /queues/:queueId/entries/add.json` | `{ issueId }` | `201` entry |
| Remove | `POST /queues/:queueId/entries/remove.json` | `{ issueId }` | `200` `{}` |
| Reorder | `POST /queues/:queueId/entries/reorder.json` | `{ issueIds }` | `200` `{ issueIds }` |

## Objects

Queue:

```json
{ "id": "5f2c…", "name": "Release 2", "entryCount": 12, "createdAt": "…Z", "updatedAt": "…Z" }
```

Entry:

```json
{ "position": 1, "projectId": "41c0…", "projectName": "Website", "issue": { } }
```

`issue` is the [issue object](../../backend/routes/issues/issues.md#issue-object) of a listing
row (no `body`). `position` is the stored 1-based position.

## Listings

- `page` and `perPage` as in the other Issues listings (default 1 and 50, `perPage` 1 to 100). A
  page past the end answers `200` with an empty list.
- **Queues** are ordered by `name`, then internal id. With `issueId`, every row also has
  `contains` (whether that queue holds the issue); an issue that is not the caller's answers
  `404 Issue not found`. `entryCount` takes one grouped query per page.
- **Entries** are ordered by `position` ascending. A page loads issues, projects, labels, links,
  counts and claims with a bounded number of queries, whatever its size. A read enqueues no job.
- **All issue ids** returns the whole membership in queue order (at most 5,000). It is the input
  a client needs for a reorder.

## Writes

- **Create and rename:** `name` is a string, trimmed, 1 to 100 code points. A rename to the
  stored value writes nothing and answers `200`. A change of case only is written.
- **Add:** appends at the end. The issue is looked up among the issues of the caller's live
  projects, in any state; closed, blocked and claimed issues can be added.
- **Remove:** deletes the entry and renumbers. The issue is not changed.
- **Reorder:** `issueIds` is the complete membership in its new order, each id exactly once,
  0 to 5,000 uuids, matched and echoed lowercased. It is all-or-nothing, checked under the queue
  lock. A list that misses a current member, or names anything that is not one (removed,
  never added, another user's or unknown), answers `409 QUEUE_REORDER_STALE` and changes
  nothing. Two reorders of the same membership are last-write-wins. The same order as stored
  writes nothing.
- The reorder route must accept a body of 5,000 uuids (about 200 KB, above Express's 100 KB
  default): give that route alone a 256 KB JSON limit. Other routes keep theirs.

## Errors

| Status | Code | Message | Where |
|---|---|---|---|
| `400` | `VALIDATION_FAILED` (existing) | standard | Bad body or path id, including duplicate ids in `issueIds` (compared case-insensitively) |
| `401`, `403` | existing | standard | `JwtGuard`, `OriginGuard` |
| `404` | `NOT_FOUND` (existing) | `Queue not found` | Missing or another user's queue |
| `404` | `NOT_FOUND` (existing) | `Issue not found` | `issueId` missing, another user's or of a deleted project |
| `409` | `QUEUES_LIMIT_REACHED` | `You reached the maximum number of queues` | Create |
| `409` | `QUEUE_ENTRIES_LIMIT_REACHED` | `This queue reached the maximum number of issues` | Add |
| `409` | `QUEUE_NAME_TAKEN` | `A queue with this name already exists` | Create, rename |
| `409` | `QUEUE_ENTRY_ALREADY_EXISTS` | `This issue is already in the queue` | Add (checked before the cap) |
| `409` | `QUEUE_ENTRY_NOT_FOUND` | `This issue is not in the queue` | Remove |
| `409` | `QUEUE_REORDER_STALE` | `The queue changed; reload and try again` | Reorder |
| `429` | `ISSUE_EDIT_RATE_LIMITED` (existing) | existing | Every queue write |

- New codes join `ErrorCodes`, with their helpers in `issues/issue-queue-http-errors.ts`. No new
  `error.meta`.
- `ER_DUP_ENTRY` of either queue table is caught at the write and mapped to its `409`.

## Rate limit

Create, rename, delete, add, remove and reorder each weigh 1 in the existing per-user
[issue edit window](../../modules/issues/security.md#request-rate-limits), whatever the size of
the queue. Reads are not limited. No new environment variable.

## Order of checks

DTO validation (`400`), rate limit (`429`, writes only), queue access (`404`), issue access
(`404`), then the transaction with its `409`s. A refused call writes nothing.

## Compatibility

All routes are new. No existing response gains a field.

## Required tests

E2e with fakes unless tagged.

- The [route access matrix](../../backend/routes/issues.md#required-tests) covers every queue
  route: `401`, `OriginGuard`, cache headers, `user-scoped`, no `GET`, another user's queue
  `404`, malformed uuids `400`.
- Create, list, show, rename and delete; name trimming, limits with a 4-byte character,
  duplicates by case and accents `(db)`, no-op rename.
- Listing defaults, bounds, order and totals; `contains` with `issueId`; bounded query count
  `(db)`.
- Add: appends, `409` on a repeat, cap `409`, another user's issue answers like a missing one,
  closed, blocked and claimed issues accepted.
- Remove: order of the others kept; `409` for an issue not in the queue.
- Reorder: success; partial, extra, stale, foreign and unknown ids answer
  `409 QUEUE_REORDER_STALE` with no change; duplicates `400`; empty list on an empty queue; a
  5,000-id body is accepted.
- Every write counts in the edit window; a refused call changes nothing.
- No response holds an internal id or `user_id`.

# Issue activity graph: stats API and aggregation

Part of the [Issue activity graph spec](specs.md).

## Routes

Conventions are those of [the Repositories routes](../../backend/routes/repositories.md#every-route):
every route is `POST`, needs a session, is scoped to the caller, is declared `user-scoped`
([caching](../../architecture/caching.md#cache-classes)), is covered by `OriginGuard`, is not
warmed by Navi and uses the standard
[error body](../../architecture/backend/error-responses.md).

| Action | Route | Body | Success |
|---|---|---|---|
| Repositories and sync states | `POST /activity/repositories.json` | none | `200` `{ repositories }` |
| Start history | `POST /activity/history/start.json` | `{ githubId }` | `202` activity repository (`200` when the backfill had already finished) |
| Refresh | `POST /activity/refresh.json` | `{ githubId }` | `202` activity repository |
| Stats | `POST /activity/stats.json` | [stats request](#stats-request) | `200` [stats response](#stats-response) |

`repositories` holds every added repository of the caller, ordered by `fullName`. Each
**activity repository** is:

```json
{
  "githubId": 123456,
  "fullName": "darthjee/kerghan",
  "private": false,
  "state": "complete",
  "phase": "refresh",
  "failureReason": null,
  "blockedReason": null,
  "resumeAt": null,
  "historyComplete": true,
  "coverageStart": "2019-03-02T18:04:11Z",
  "lastSuccessfulSyncAt": "2026-11-07T11:00:00Z",
  "progress": { "pagesProcessed": 12, "issuesStored": 934 }
}
```

- `state`, `phase` and `failureReason`: [sync states](collection-and-jobs.md#sync-states).
  `phase` and `progress` are `null` for `never_synced`.
- `blockedReason`: why a sync cannot be started now (`no_integration`, `credential_invalid`,
  `repository_unavailable`), or `null`.
- `historyComplete`: a backfill has finished at least once.
- `coverageStart`: the earliest creation time observed, or `null`. It is not a promise that GitHub
  still exposes every older issue.
- No response carries an internal id, `user_id`, an integration field or anything derived from a
  credential.
- Polling these routes reads only Kerghan's database and never starts or changes a sync.

| Status | Code | When |
|---|---|---|
| `400` | `VALIDATION_FAILED` | Invalid body, date, range, grouping or time zone. |
| `404` | `NOT_FOUND` (`Repository not found`) | Any `githubId` that is not an added repository of the caller. |
| `409` | `ACTIVITY_NO_INTEGRATION` | Start or refresh with `no_integration` or `credential_invalid`. |
| `409` | `ACTIVITY_REPOSITORY_UNAVAILABLE` | Start or refresh on an Unavailable repository. |
| `409` | `ACTIVITY_HISTORY_INCOMPLETE` | Refresh before a backfill has finished. |

## Stats request

```json
{
  "from": "2026-01-01",
  "to": "2026-03-31",
  "githubIds": [123456],
  "groupBy": "month",
  "timeZone": "America/Sao_Paulo"
}
```

All fields are required.

- `from`, `to`: real calendar dates, `YYYY-MM-DD`, both **inclusive**, read in `timeZone`.
- `to` before `from` is rejected. `from` equal to `to` is one day.
- **10-year maximum:** `to` must be before the date ten calendar years after `from`
  (`2017-01-01` to `2026-12-31` passes, to `2027-01-01` fails). For a `from` of 29 February with no
  such date ten years later, the limit is 1 March.
- `githubIds`: one or more added repositories; duplicates count once. One that is not eligible
  refuses the whole request.
- `groupBy`: `day` or `month`.
- `timeZone`: an IANA zone name known to the server (`UTC` included). Fixed offsets and unknown
  names are rejected. The API has no default and stores no preference: the
  [frontend](frontend.md#filters) sends the browser's zone.

## Stats response

```json
{
  "from": "2026-01-01",
  "to": "2026-03-31",
  "groupBy": "month",
  "timeZone": "America/Sao_Paulo",
  "buckets": [
    { "period": "2026-01", "opened": 4, "closed": 2 },
    { "period": "2026-02", "opened": 0, "closed": 0 },
    { "period": "2026-03", "opened": 7, "closed": 9 }
  ],
  "repositories": [ "... one activity repository per requested githubId" ]
}
```

- `period` is `YYYY-MM-DD` for `day` and `YYYY-MM` for `month`.
- Every period of the range has a bucket, in ascending order, zero when empty.
- Counts are totals over the selected repositories.
- A repository with no data (`never_synced`, or empty) contributes zero, and one with partial
  history contributes what is stored. `repositories` says which is which, so the response never
  presents partial data as complete.
- A stats request reads only the database. It never calls GitHub or queues a sync.

## Counting and bucketing

- Timestamps are stored in UTC. An instant belongs to the calendar date it has in `timeZone`, by
  that zone's rules at that instant, including daylight saving time.
- A day runs from its local start to the next local start, whether it lasts 23, 24 or 25 hours. A
  calendar date the zone skipped has a zero bucket.
- **Opened:** one per record, in the period of its `created_at`.
- **Closed:** one per record with a `closed_at`, in the period of that value. A reopened issue has
  none and does not count as closed, including in periods where it was closed before. Closing it
  again counts it only at the new time.
- Only events whose local date is within `from` and `to` count, so the first and last month may be
  partial. An issue may count as opened, closed, both or neither.
- The result does not depend on the database server's time zone.

## Required tests

- **Access:** session required on every route; foreign, not-added and unknown `githubId` all
  answer the same `404`; skip-cache headers on every route.
- **Validation:** inverted range; a one-day range; the 10-year boundary on both sides, and from 29
  February; impossible dates; empty `githubIds`; unknown zone and fixed offset; unknown
  `groupBy`.
- **Boundaries:** events at local midnight, at the first and last instant of `from` and `to`, and
  across month and year ends, in zones ahead of and behind UTC and with a non-whole-hour offset.
- **DST:** both transitions, by day and by month, and a zone whose midnight does not exist.
- **Counting:** zero-filled buckets; several repositories summed; duplicated `githubIds`; open,
  closed, reopened and closed-again issues.
- **Incomplete and empty data:** never synced, empty repository, partial and failed history are
  reported as such.
- **Private and unavailable:** stored data of a private or now Unavailable repository is returned
  to its owner only.
- **No side effects:** stats and list requests make no GitHub call and queue nothing.

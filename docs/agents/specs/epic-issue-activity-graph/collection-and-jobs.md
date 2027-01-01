# Issue activity graph: collection and jobs

Part of the [Issue activity graph spec](specs.md).

## GitHub access

- Every call is made by the backend, inside the Integrations module, with the owner's integration
  ([credentials stay in the backend](../../architecture/security.md#github-credentials-stay-in-the-backend)).
  There is no unauthenticated fallback.
- The [GitHub service](../../modules/integrations/github-service.md) gains one fixed, `GET`-only
  listing operation for activity. It returns, per entry, only the issue id, number, `createdAt`,
  `closedAt` (`null` unless GitHub says the issue is closed), `updatedAt` and whether it is a pull
  request. Every other field is discarded inside the adapter.
- It follows the existing [issue operations](../../modules/integrations/github-service/issues.md):
  fixed base URL, path built from the stored owner and name, no redirect followed except as their
  redirect rules allow, body cap, `{ issues: read, metadata: read }` for a GitHub App token, and
  safe log fields only.
- **Repository identity:** each run first reads the repository at the stored owner and name and
  checks that its id is the stored `githubId`. On a mismatch or a not-found answer the run fails
  with `repository_unavailable` and stores nothing.
- **Integration choice:** the candidates are the owner's usable integrations whose source lists
  the repository, as in
  [Issues integration selection](../../modules/issues/sync.md#integration-selection), oldest
  first. A GitHub handle is not a candidate. The next candidate is tried only after a `401`, a
  non-rate-limit `403` or an unusable integration; never after a rate limit, timeout or `5xx`.

## Starting a sync

Both actions are explicit user requests ([routes](stats-api.md#routes)). Nothing else starts,
schedules or repeats a sync: no timer, webhook, boot sweep or page visit.

| Action | Precondition | Effect |
|---|---|---|
| Start history | Added repository | First time: records consent and queues a backfill. Unfinished backfill that failed: queues it again, from its checkpoint. Backfill already finished: nothing is queued. |
| Refresh | Backfill finished once | Queues a refresh from the stored cursor. |

- Both are refused, with nothing recorded, when the repository is Unavailable
  (`repository_unavailable`; Unknown is allowed) or no candidate integration resolves
  (`no_integration`, or `credential_invalid` when an integration lists it but is not usable).
- While a repository is `queued` or `running`, either action queues no second job and answers the
  current state. The claim is atomic: one run per user and repository.

## Sync states

| State | Meaning |
|---|---|
| `never_synced` | Not opted in. No row exists. |
| `queued` | A job waits to run, or waits for a rate limit (then `resume_at` is set). |
| `running` | A job holds the run. |
| `complete` | The last backfill or refresh finished. |
| `failed` | The last one stopped, with a `failure_reason`. |

`phase` is `backfill` until a backfill has finished once, and `refresh` after that.

| `failure_reason` | When |
|---|---|
| `no_integration` | No candidate integration resolves when the job runs. |
| `credential_invalid` | Every candidate is unusable or answers `401`. |
| `forbidden` | Every candidate fails on credentials and at least one answers a non-rate-limit `403`. |
| `repository_unavailable` | The repository is Unavailable, not found, moved or no longer the same repository. |
| `github_unavailable` | Transient failures (`5xx`, timeout, network error, malformed answer) used up the retries. |
| `interrupted` | The run was lost (restart or crash), or stopped on an internal error. |

- A `queued` or `running` row whose heartbeat is older than a 5-minute lease **reads** as
  `failed` with `interrupted` (for a rate-limit wait, the lease counts from `resume_at`). Reading
  never writes or enqueues. The user starts it again.
- A failure never removes or changes the records already committed.

## Pagination and checkpoints

Backfill and refresh are the same walk; only the starting cursor differs.

- Request: `GET /repos/{owner}/{name}/issues` with `state=all`, `sort=updated`, `direction=asc`,
  `per_page=100`, `page`, and `since` when there is a cursor. A backfill starts with no cursor and
  page 1. A refresh starts at the stored cursor.
- `since` is the cursor minus one second, so entries at the boundary are read again.
- After a page: if its greatest `updatedAt` is later than the cursor, the cursor becomes that
  value and the page returns to 1; otherwise the page number advances.
- The walk ends when a page has no next page.
- **A page is one transaction:** its records, the new cursor and page, `pages_processed` and the
  heartbeat are committed together, guarded by the run id. A run that lost the claim writes
  nothing.
- A resumed or retried run continues from the committed checkpoint.
- **Idempotency:** records are upserted on (user, `githubId`, issue id). An entry whose
  `updatedAt` is older than the stored one changes nothing. Reading an entry again, or running
  twice, never duplicates a record or a count.
- **Pull requests** are skipped: never stored or counted. They still move the cursor.
- A refresh therefore picks up new issues, closes (`closed_at` set) and reopens (`closed_at` back
  to `NULL`) changed since the prior successful sync.
- An entry without a valid id, number or timestamp fails the run (`github_unavailable`), so a
  history is never marked complete with a silently dropped issue.
- On success: `state` is `complete`, `last_successful_sync_at` is set, and for a backfill
  `backfill_completed_at` is set. A repository with no issue completes with no record.

## Job, rate limits and retries

- One job type, `activity.sync`, on [WorkersService](../../modules/workers.md). Its only
  parameter is the internal id of the activity repository: no content and no credential.
- Before any GitHub call the job checks, in order: the row exists and its run is current; the
  owner is approved; the repository is still added and not Unavailable; a candidate integration
  resolves.
- **Rate limit:** the run commits what it has, goes back to `queued` with `resume_at` (GitHub's
  reset time, or 60 seconds when none is given) and makes no call until then. A timer resumes it
  from the checkpoint. This only finishes a run the user started. A wait never consumes a retry
  and is never a failure. The timer lives in memory: after a restart the run reads `interrupted`.
- **Transient failures** are retried within the engine's
  [retry values](../../modules/workers.md#configuration), counted by the job itself; the last
  attempt ends in `github_unavailable`.
- Credential and repository failures are not retried.
- **Progress** is the `phase`, the pages committed and the number of issues stored. The GitHub
  listing gives no reliable issue total (it mixes in pull requests), so no percentage is shown.
- All times come from the injected `Clock`, never `NOW()`.

## Required tests

- **No automatic collection:** boot, page visits, stats requests and time passing queue no job.
- **Start and refresh:** each precondition and refusal; refresh before a finished backfill is
  refused; a second action while `queued` or `running` queues nothing, also under concurrency.
- **Pagination:** several pages; more than 100 issues sharing one `updated_at`; issues updated or
  deleted during the walk are neither skipped nor duplicated; an empty repository completes.
- **Idempotency:** running the same backfill or refresh twice yields the same records and counts;
  an older entry does not overwrite a newer one.
- **Checkpoints:** a run stopped between pages resumes from the checkpoint; a run that lost the
  claim writes nothing; a lost run reads `interrupted` after the lease and can be started again.
- **Rate limits** (fake clock): no call before `resume_at`; the 60-second fallback; no retry
  consumed; no fallback to another integration.
- **Retries and failures:** each `failure_reason`; retries end in `github_unavailable`; records
  committed before a failure stay, and the history reads incomplete.
- **Pull requests:** listed pull requests are never stored, and still advance the cursor.
- **Closing:** close, reopen and close again leave only the current `closed_at`.
- **Integrations:** candidate order and credential-only fallback; no candidate; a handle alone is
  refused; a private repository syncs with its integration.
- **Identity:** another repository now at the same owner and name stores nothing.
- **Boundary:** only the listed fields leave the adapter, and no call is made without a
  credential.

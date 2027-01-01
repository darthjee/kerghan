# Issue activity graph: data model and privacy

Part of the [Issue activity graph spec](specs.md).

## Ownership

- Every record belongs to exactly one user, taken from the session, never from the request.
- History belongs to one **added** repository of that user, identified by the user and the GitHub
  repository id (`githubId`), as in
  [Repositories](../../modules/repositories/data-model.md#repositories).
- Only an added repository is eligible. A row that is not added, another user's repository and an
  unknown `githubId` are all the same to the API: `404`.
- Two users who add the same GitHub repository get independent records and sync state. Nothing is
  shared or reused between them.
- Admins have no access to anyone's activity.
- Every query filters by `user_id` in the query itself, never by loading a row and comparing.
- The Activity module reaches Repositories, Integrations and Auth only through their exported
  services and events: no cross-module JOIN and no physical foreign key.

## Consent

- Nothing about a repository is collected until its owner starts its history sync. Adding a
  repository, listing, visiting the graph or asking for stats collects nothing and calls no GitHub
  issue endpoint.
- Starting the history sync of a repository is the consent, per repository. It is recorded with
  its time (`consented_at`) and never set by anything else.
- A refused start (see [Starting](collection-and-jobs.md#starting-a-sync)) records no consent and
  creates no row.
- There is no bulk or default opt-in: no "all repositories" start, and no opt-in at Add.

## Stored data

The module owns two tables, under its own prefix. Only these values are persisted.

**Activity repository** (`activity_repositories`): consent, sync state and progress. One row per
(user, `githubId`).

| Value | Meaning |
|---|---|
| user id, GitHub repository id | Owner and repository. |
| `consented_at` | When the user started the history sync. |
| `state`, `phase`, `failure_reason` | [Sync states](collection-and-jobs.md#sync-states). |
| run id, heartbeat, `resume_at` | Which run may write, its liveness, and a rate-limit wait. |
| cursor (time and page), `pages_processed` | [Checkpoint and progress](collection-and-jobs.md#pagination-and-checkpoints). |
| `backfill_completed_at` | Set the first time a backfill finishes. Never cleared. |
| `last_successful_sync_at` | End of the last successful backfill or refresh. |

**Activity issue** (`activity_issues`): one row per (user, `githubId`, GitHub issue id), unique.

| Value | Meaning |
|---|---|
| user id, GitHub repository id | Owner and repository. |
| GitHub issue id, issue number | Identity. Both are `bigint`-safe. |
| `created_at` | GitHub's creation time. |
| `closed_at` | Nullable. GitHub's close time while the issue is closed, `NULL` while it is open. |
| `updated_at` | GitHub's last update time. |

- `created_at` and `updated_at` are GitHub's values, never the time Kerghan wrote the row.
- All timestamps are stored in UTC.
- **Never stored:** title, body, labels, comments, author, assignees, state reason, URLs or any
  other part of the issue payload. No raw response is kept, cached, queued or logged.
- The coverage start is derived: the earliest `created_at` among the repository's records, or none
  when it has no record.
- No integration id, credential or anything derived from one is stored.

## Retention and deletion

- A record is never deleted because GitHub stopped returning the issue (deleted, transferred,
  converted, access lost). It keeps its last observed values.
- Records and sync state are kept when the repository reads Unavailable or its integration is
  deleted or invalid. They stay readable by their owner, and no new data can be collected.
- **User deletion:** the module listens to `user.deleted`, following the
  [Repositories convention](../../modules/repositories/data-model.md#user-deletion), and deletes
  every activity row of the user in one transaction. A queued or running job of that user then
  writes nothing.
- Removing an added repository does not exist today, and this feature does not add it.

## Required tests

- **Ownership:** another user's repository answers exactly like an unknown one on every route
  (same status, code and message); their records never appear in stats or lists; a request with
  one own and one foreign `githubId` is refused whole.
- **Admin:** an admin gets no access to another user's activity.
- **Consent:** adding, listing and asking for stats create no activity row and make no GitHub
  issue call; a refused start records no consent; starting one repository opts in no other.
- **Minimal persistence:** after a sync of issues carrying titles, bodies, labels and comments,
  the tables hold only the values listed above, and no log, job parameter or response carries the
  content.
- **Private repository:** its records are readable by its owner only, and remain readable after
  its integration is deleted.
- **Retention:** an issue no longer returned by GitHub keeps its record after a refresh.
- **User deletion:** every activity row of that user is removed, other users' rows stay, and a
  running job writes nothing afterwards.

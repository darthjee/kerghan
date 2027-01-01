# Issue queues — Data model

Tables, positions, limits, concurrency and cleanup. Back to the [spec hub](specs.md).

Both tables belong to the `issues` module and follow its
[conventions](../../modules/issues/data-model.md#overview-and-module-layout): `int`
auto-increment ids that are never exposed, logical foreign keys only, `datetime` columns written
from the injected `Clock`, `idx_<table>_<cols>` index names.

## `issues_queues`

| Column | Type | Notes |
|---|---|---|
| `id` | `int` auto-increment | Internal. |
| `uuid` | `char(36)` | Public id, from `randomUUID()` at insert; unique. The API calls it `id`. |
| `user_id` | `int` | Logical FK to `auth_users.id`. The owner. |
| `name` | `varchar(100)` | Trimmed, not blank, counted in code points. |
| `created_at`, `updated_at` | `datetime` | `updated_at` moves on a rename and on every membership or order change made through the queue routes. |

- Unique on (`user_id`, `name`). The default `utf8mb4_0900_ai_ci` collation makes names that differ
  only by case or accents duplicates. The database decides simultaneous creations and renames.

## `issues_queue_entries`

| Column | Type | Notes |
|---|---|---|
| `id` | `int` auto-increment | Internal. An entry has no public id: it is named by its queue and issue. |
| `queue_id` | `int` | Logical FK to `issues_queues.id`. |
| `issue_id` | `int` | Logical FK to `issues.id`. |
| `position` | `int` (signed) | 1-based. |
| `created_at` | `datetime` | When the issue was added; a reorder keeps it. |

| Index | Serves |
|---|---|
| unique (`queue_id`, `issue_id`) | Once per queue; entry lookup. |
| unique (`queue_id`, `position`) | Queue order, for listing and selection. |
| (`issue_id`) | Deletion cleanup and "which queues hold this issue". |

- No `user_id`: an entry derives its access from its queue, and its issue from its project.
- The migration is additive (`<timestamp>-issues-<action>.ts`); `down` drops the entries table,
  then the queues table.

## Positions

- **Dense:** after every committed write, a queue of `n` entries holds exactly the positions
  `1..n`.
- Adding gives the new entry `n + 1`.
- Removing an entry, or entries by deletion cleanup, renumbers the ones after it without changing
  their relative order.
- No write may hit the unique (`queue_id`, `position`) index on a transient value. Use ordered
  updates or a two-step renumber through negative temporary values, with set-based or batched
  statements, never one round trip per entry.
- Closing, blocking, claiming or editing an issue never touches its entries.

## Limits

| Limit | Value | Refusal |
|---|---|---|
| Queues per user | 100 | `409 QUEUES_LIMIT_REACHED` |
| Entries per queue | 5,000 | `409 QUEUE_ENTRIES_LIMIT_REACHED` |

- Fixed constants: no environment variable.
- The queue cap is checked in the creating transaction under the exclusive user row lock
  (`lockExistingUserForUpdate`), as the project cap is. A user deleted meanwhile creates nothing.
- The entry cap is checked in the adding transaction under the queue row lock.

## Concurrency and lock order

- Every queue write runs in one `READ COMMITTED` transaction, so reads after a lock see the
  latest commits.
- Every membership or order change (add, remove, reorder, delete queue, deletion cleanup) locks
  the queue row `FOR UPDATE` first among queue data, so writes of one queue serialize. Rename
  locks it too.
- The module's [lock order](../../modules/issues/data-model.md#cleanup) gains two steps at its
  end: projects, issues, dependency edges, sub-issue rows, links, markers, **queues (ascending
  id), queue entries**.
- A transaction holding a queue lock never asks for a project or issue lock afterwards.

| Write | Locks, in order |
|---|---|
| Add an entry | The issue's live project, the issue, the queue. |
| Remove, reorder, rename, delete queue | The queue. |
| Issue or project deletion | As today, then the affected queues, then their entries. |

- An issue or project deleted while an add waits makes the add answer `404 Issue not found`; a
  queue deleted while a write waits makes it answer `404 Queue not found`. No entry is left
  dangling.

## Cleanup

All in the deleting transaction, after the markers:

- **Single issue deletion:** find the queues holding the issue, lock them in ascending id order,
  delete the issue's entries and claim, renumber those queues.
- **Project deletion:** the same for all of the project's issues.
- **`user.deleted`:** delete the entries and then the queues of the user.
- **Queue deletion:** delete its entries, then the queue. Issues, claims and other queues are
  untouched.

Removing or changing a project's repository deletes no issue, so it changes no queue.

## Required tests

All `(db)`, the [DB-backed tier](../../modules/issues/testing.md#tiers).

- The migration creates both tables and `down` drops them in reverse.
- The three unique constraints and the (`user_id`, `name`) constraint are enforced; names
  differing only by case or accents collide.
- Positions are `1..n` after add, remove from the start, middle and end, reorder, single issue
  deletion, project deletion (several entries of one queue) and a full reversal of a queue.
- Simultaneous creations at 99 queues, and simultaneous adds at 4,999 entries, never pass the cap.
- Two simultaneous adds to one queue get distinct consecutive positions.
- Add, remove and reorder racing on one queue serialize, without deadlock.
- Add racing issue deletion and project deletion, both orders: no dangling entry.
- Two deletions in different projects that share queues do not deadlock.
- `user.deleted` removes the user's queues and entries and no other user's.

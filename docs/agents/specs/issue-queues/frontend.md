# Issue queues — Frontend

Screens, flows and states. Back to the [spec hub](specs.md). The Issues
[UI conventions](../../modules/issues/frontend.md) apply: hash routes, react-bootstrap tables,
`ConfirmModal`, the error map, the rate-limit countdown and buttons disabled while their call is
in flight. The API is in [api.md](api.md).

## Screens

| Route | Screen |
|---|---|
| `#/queues` | Queue list and "New queue" |
| `#/queues/:queueId` | One queue: name, actions and ordered issues |

- The header gains a "Queues" link next to "Projects", for logged-in users only.
- Page numbers live in the hash query, as in the other lists.

## Queue list

- Rows: name (link to the queue) and issue count.
- "New queue" opens a form with one field, Name (1 to 100). `201` opens the new queue.
  `QUEUE_NAME_TAKEN` shows on the field; `QUEUES_LIMIT_REACHED` shows on the form.
- Empty: "You have no queues yet." with "New queue".

## Queue page

- Header: the name, "Rename", "Delete queue". Delete asks a plain confirmation saying that the
  issues are not deleted; a `404` counts as done.
- Rows, in queue order: position, issue title (link to the issue page), project name, Open/Closed
  badge, a "Claimed" badge, a "Has blockers" badge when `blockedByCount` is above 0 (that count
  includes closed blockers, so the badge does not say "Blocked"), move actions and "Remove".
- Empty: "This queue has no issues." with "Add issue".
- **Add issue:** a picker over `POST /issues/search.json` (debounced, out-of-order answers
  ignored). `QUEUE_ENTRY_ALREADY_EXISTS` shows on the picker;
  `QUEUE_ENTRIES_LIMIT_REACHED` shows as an error.
- **Remove:** no confirmation; `QUEUE_ENTRY_NOT_FOUND` counts as done. The page is re-read.

## Reordering

- Each row offers "Move up", "Move down", "Move to top" and "Move to bottom". No drag and drop.
- A move reads `entries/ids.json`, applies the move to that list and sends it to
  `reorder.json`, then re-reads the page. So a move also works across page boundaries.
- `QUEUE_REORDER_STALE`: re-read and show "The queue changed; reload and try again." The move is
  not retried automatically.

## Issue page

- A "Queues" panel lists the queues holding the issue (`mine.json` with `issueId`,
  `perPage: 100`, rows with `contains`), each with a link and "Remove".
- "Add to queue" offers the other queues. With no queue at all, the panel links to `#/queues`.
- Adding appends to the end of the chosen queue.

## States

- Loading, load failure with Retry, and "Queue not found" (for `404` and malformed ids, with a
  link to `#/queues`) follow the
  [Issues states](../../modules/issues/frontend/states.md#empty-loading-and-error-states).
- `ISSUE_EDIT_RATE_LIMITED` shows the "Try again in N s" countdown.
- Names and titles render as text; no `dangerouslySetInnerHTML`; ids from the hash are checked as
  uuids; nothing is written to `localStorage`.

## Required tests

Frontend tier, in the client, controller and render layers.

- Both routes resolve; the header link shows for logged-in users only.
- Create, rename and delete, with each error and the `404`-as-done case.
- List and queue page: rows, badges, paging, empty, loading, error and not-found states.
- Add (picker, out-of-order answers, each error) and remove, including `QUEUE_ENTRY_NOT_FOUND`.
- Each move sends the complete reordered ids, also across a page boundary; disabled at the ends;
  `QUEUE_REORDER_STALE` re-reads and shows the notice.
- Issue page panel: holding queues, add, remove, no queues, rate-limit countdown.
- Static: queue names and titles rendered as text, no `dangerouslySetInnerHTML`.

# Issue activity graph: frontend experience

Part of the [Issue activity graph spec](specs.md).

## Page

- A top-level **Activity** navbar link to `#/activity`, visible like the
  [Repositories link](../../modules/repositories/frontend.md#placement): to logged-in, approved
  users.
- The page talks only to Kerghan's [activity routes](stats-api.md#routes). It never calls GitHub,
  and does not use the live issue data of other screens.
- With no added repository, it explains that one is needed and links to `#/repositories`.

## Filters

- Start date and end date, both inclusive.
- One or more added repositories.
- Grouping: day or month.
- Time zone: an IANA zone, defaulting to the browser's, changeable on this page only. It is not
  saved to the account.
- An inverted or longer than 10 years range shows an inline message and sends no request. A
  server refusal shows an error, never an empty graph.

## Graph

- Two series over time, **Opened** and **Closed**, one point or bar per bucket of the
  [response](stats-api.md#stats-response), including zero buckets.
- The graph is readable without relying on color alone, and its values are also available as
  text.
- It states that "Closed" reflects each issue's current state: reopened issues are not counted.
- When the selection has no data at all, it says why (not started, in progress, failed, or no
  issue in the period) and never shows that as a complete zero history.
- When any selected repository is not complete, a warning beside the graph names it.

## History and refresh

Each added repository shows its status, coverage start (a date in the selected zone) and last
successful sync.

| State | Shown | Action |
|---|---|---|
| `never_synced` | "History not collected" | **Start history** |
| `queued` | "Queued", or "Waiting for GitHub's rate limit until X" | none |
| `running` | "Collecting history" or "Refreshing", with pages processed and issues stored | none |
| `complete` | "History collected", "data from D", "last synced X ago" | **Refresh** |
| `failed`, history incomplete | "History incomplete" and the reason | **Retry** (start history) |
| `failed`, history complete | "Last refresh failed" and the reason; data as of the last successful sync | **Retry** (refresh) |

- **Consent:** Start history opens a confirmation first. It says that Kerghan will read this
  repository's issues with the user's integration and store, for each issue, its number and id and
  its created, closed and updated times, never its title, body, labels or comments; and that the
  app offers no way to stop or delete this history yet. Cancelling sends nothing. A Retry asks
  nothing again.
- A `blockedReason` disables the actions with its explanation: no usable integration (link to
  `#/account/integrations`) or repository unavailable.
- No progress percentage is shown.
- Refresh is manual only. While a selected repository is `queued` or `running`, the page polls
  `POST /activity/repositories.json` to update its status, stops when none is or on leaving the
  page or `401`, and reloads the graph when a sync finishes.
- Data retained for issues GitHub no longer returns cannot be detected; the coverage date is
  described as "earliest issue observed".

## Required tests

- **Consent:** nothing is started by loading the page or changing filters; cancel sends nothing;
  confirm starts only that repository.
- **States:** every row of the table, each failure reason, the rate-limit wait and the blocked
  reasons; incomplete history is never worded as complete.
- **Filters:** the browser zone as default and a changed zone sent; inverted and over-10-year
  ranges send no request.
- **Graph:** zero buckets, several repositories, no-data and partial warnings, and the text
  alternative.
- **Refresh:** only on the user's action; polling starts and stops as stated.
- **Empty and private:** no added repository; an empty repository; a private repository without a
  usable integration.
- **Access:** the link and page are hidden from logged-out and unapproved users.

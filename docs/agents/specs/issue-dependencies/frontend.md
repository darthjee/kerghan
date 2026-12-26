# Issue dependencies — Frontend

Part of [the hub](specs.md). One new panel on the issue page
([screens-and-flows.md](../../modules/issues/frontend/screens-and-flows.md#issue-page-and-forms)),
placed right after the existing link panel, plus one new badge on the project issue list.

## Scope: analysis only, no enforcement

Same rule as [sync.md](sync.md#scope-analysis-only-no-enforcement) and
[api.md](api.md#scope-analysis-only-no-enforcement): the panel only shows and edits the
relationship. It never disables or warns against Close/Reopen/Delete, and it adds no "fix" button
for a `failed`/`local` edge — those states are shown plainly, with no action attached beyond
Remove (the same action available on a healthy edge).

## Issue page: the "Blocked by" panel

Right after the link panel, a new panel with two lists, read from `blocked-by.json` and
`blocking.json` on page load (one extra read each, alongside the existing issue/link read):

- **Blocked by** (the issues that block this one): each row shows the other issue's title (a link
  to its own issue page, across projects when it belongs to a different one — the same cross-project
  link style the project column already uses elsewhere), its Open/Closed badge, a small sync badge
  (`Synced`, `Pending`, `Local only`, `Sync failed`, from `syncState`), and a "Remove" action (no
  confirmation — removing a dependency is no more destructive than unlinking a single value, unlike
  deleting an issue). An open blocker renders with a plain, non-blocking notice line above the list:
  "Blocked by N open issue(s)." (count only, never a hard stop).
- **Blocking** (the issues this one blocks): the same row shape, read-only — no Remove, since
  GitHub's own API has no write endpoint for this direction either
  ([api.md](api.md#routes)); removing the relationship always happens from the blocked issue's own
  page.
- **Add a dependency:** a button opens a search picker over the caller's own open+closed issues
  across every project (title search through
  [`POST /issues/search.json`](api.md#cross-project-title-search), debounced, out-of-order answers
  ignored — the same pattern the repository picker already uses), excluding this issue itself and anything already in the
  "Blocked by" list. Picking one calls `blocked-by/add.json`; on success the list refreshes in
  place (the response already carries the refreshed array, [api.md](api.md#dependency-object), so
  no second read is needed).
- **Empty state:** "No dependencies." when both lists are empty, in the same muted style the rest
  of the module uses for empty states.

## Error handling

- `ISSUE_SELF_DEPENDENCY`: client-side, the issue itself never appears in its own picker, so this
  is a safety net only — shown inline on the picker if a race still produces it.
- `ISSUE_DEPENDENCY_ALREADY_EXISTS`: shown inline on the picker ("Already in this list"); the list
  is refreshed in case it was added from another tab.
- `ISSUE_DEPENDENCY_NOT_FOUND` on Remove: treated as done (the row disappears) — the same "a
  refused call because the thing is already gone counts as success" pattern `ISSUE_NOT_LINKED`
  already uses on unlink.
- `404` on either issue (the picked one, or this one) during Add: generic "not found", same error
  map entry the rest of the module uses.
- `ISSUE_EDIT_RATE_LIMITED`: the same inline "Try again in N s" countdown the edit form and bulk
  bar already show, reusing `retryAfterSeconds`.

## Project issue list

No new column: a dependency's presence is visible only on the issue page, to keep the list's
columns unchanged (purely additive at the list level, matching [api.md](api.md#issue-object)'s
"additive only" rule — `blockedByCount`/`blockingCount` exist on the object but are not rendered
in the list).

## Security

Same static rules as the rest of the module
([security.md](../../modules/issues/security.md), [decisions.md](../../modules/issues/frontend/decisions.md)):
no `dangerouslySetInnerHTML`; the other issue's title is rendered as text; no dependency or
integration data ever appears on screen beyond what [api.md](api.md#dependency-object) already
exposes (no internal id, no GitHub id).

## Required tests

Same three layers (client, controllers, render) as the rest of the module
([testing.md](../../modules/issues/testing.md#frontend-tests)):

- The panel renders both lists, every `syncState` badge, the open-blocker notice line, and the
  empty state.
- Add: the picker's search (debounced, out-of-order answers ignored, self and already-listed issues
  excluded), successful add refreshes in place from the response, `ISSUE_DEPENDENCY_ALREADY_EXISTS`
  and `404` shown inline.
- Remove: no confirmation, optimistic-or-refetch row removal, `ISSUE_DEPENDENCY_NOT_FOUND` treated
  as done.
- `ISSUE_EDIT_RATE_LIMITED` countdown on both Add and Remove.
- Close/Reopen/Delete behavior is unchanged by any dependency state (a static assertion that no new
  disabled/warning state was introduced on those actions).
- No `dangerouslySetInnerHTML`; title rendered as text (S1 precedent).

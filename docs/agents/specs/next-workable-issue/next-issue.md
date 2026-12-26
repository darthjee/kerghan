# Next workable issue: Next issue and claiming

Part of [the hub](specs.md). One route returns the next workable issue of a repository and can
claim it. Another releases a claim. It reads [labels](labels.md), [parent/sub-issues](sub-issues.md)
and [#739's dependencies](../issue-dependencies/model.md).

The dependencies feature only records blockers and
[enforces nothing](../issue-dependencies/sync.md#scope-analysis-only-no-enforcement). This route
reads them to skip blocked issues. That rule is unchanged for every other action: closing,
reopening, editing, deleting and release behave the same whether an issue is blocked or not.

## Route

```text
POST /issues/next.json
POST /projects/:projectId/issues/:issueId/release.json
```

Both follow [every route rule](../../backend/routes/issues.md#every-route): `POST`, `JwtGuard`,
`OriginGuard`, `user-scoped` with `X-Skip-Cache` and `no-store`, never warmed by Navi.

`next.json` body:

| Field | Rule |
|---|---|
| `repository` | Required string, `owner/name`. |
| `labels` | Optional array of names: the issue has all of them. |
| `excludeLabels` | Optional array of names: the issue has none of them. |
| `epic` | Optional uuid of one of the caller's issues: only its descendants. |
| `priorityLabels` | Optional ordered array of names. |
| `claim` | Optional object, `{ leaseSeconds? }`. Present means claim the returned issue. |

- `repository` is resolved case-insensitively among the caller's own repository rows, with the
  `fullName` rules of the [repo ref](../../backend/routes/issues.md#exposed-identifiers), then to
  the caller's live project on that row. An unknown repository, or one with no project of the
  caller, answers the same `404 NOT_FOUND`.
- An `epic` that is not one of the caller's issues answers `404 NOT_FOUND` (`Issue not found`).
- Label names follow the input rules of [labels](labels.md#limits-and-errors).
- The route answers also while the repository is Unavailable.

## Filters and workable rule

An issue of the resolved project is a **candidate** when its stored state is `open`, it has every
name in `labels`, none in `excludeLabels`, and, with `epic`, it is a descendant of it, at any level
(see the [`epic` filter](sub-issues.md#epic-filter)). The `epic` issue itself is not a candidate.
The walk may pass through issues of the caller's other projects; candidates stay in the requested
repository.

A candidate is **workable** when it is:

- **not blocked:** no issue that blocks it has state `open`, wherever that blocker lives among the
  caller's projects, synced or local-only; and
- **not claimed:** it has no unexpired claim.

The state used is the one Kerghan stores. The route never calls GitHub; the caller refreshes the
project through the existing manual sync. A dependency cycle leaves its issues never workable;
there is no cycle detection, as in #739.

## Ordering

1. With `priorityLabels`, issues carrying an earlier one come first; issues carrying none come
   last.
2. Then oldest first: GitHub issue number when linked, then creation date.
3. Then internal id, so the answer is deterministic.

No ranking is stored. Selection is a bounded, user-scoped query over one project, on indexes.

## Claims

- A new table, `issues_claims`: `int` auto-increment `id` (never exposed), `issue_id` (logical FK,
  unique), `expires_at`, `created_at`, with times from the injected `Clock`. An expired row counts
  as no claim and may be replaced.
- **Lease:** `leaseSeconds` is an integer, default 3600, maximum 86400. Anything else answers
  `400 VALIDATION_FAILED`.
- **Atomic.** Selection and claim run in one transaction that locks the project row first, the
  module's [lock order](../../modules/issues/data-model.md#cleanup), so two requests never claim
  the same issue.
- **A claim ends** when it is released or expires. A claimed issue is skipped by other requests.
- A claim only affects `next.json`. It does not block edits, state changes or deletion, and it is
  never synced to GitHub: it creates no marker and does not change `updated_at`.
- Claims are deleted with their issue, project or user.
- **Release** answers `200` with the issue, after the single access check;
  `409 ISSUE_NOT_CLAIMED` when there is no unexpired claim.
- Issue responses gain `claim`: `{ expiresAt }` or `null`.

## Response

`200`:

```json
{
  "issue": null,
  "claim": null,
  "blockedCount": 2,
  "claimedCount": 1
}
```

- `issue` is the [issue object](../../backend/routes/issues/issues.md#issue-object), or `null`
  when nothing is workable. That is a success, not an error.
- `claim` is `{ expiresAt }` when this call claimed the issue, else `null`.
- `blockedCount` and `claimedCount` count the candidates left out for each reason.

## Access, credentials, rate limits and logging

- **Access:** every row is reached through the caller's own project. Another user's repository,
  project or issue is indistinguishable from a missing one. Admins have no extra access.
- **Credentials:** none. No GitHub call, no integration.
- **Rate limits:** a new per-user, in-memory fixed window as the module's
  [other limits](../../modules/issues/security.md#request-rate-limits), set by
  `KERGHAN_ISSUES_NEXT_MAX_PER_WINDOW` and `KERGHAN_ISSUES_NEXT_WINDOW_MS`, checked after DTO
  validation and before any lookup. It answers `429 ISSUE_NEXT_RATE_LIMITED` with `Retry-After`
  and `retryAfterSeconds`, and a refused call claims nothing. Release counts in the
  `ISSUE_EDIT_RATE_LIMITED` window.
- **Logging:** internal ids and outcome only. Never a title, body, label name or repository name.

## Open questions

For the selection and claiming enhancement (#750):

- [ ] Whether a claim has a holder. #746 says "not claimed by someone else", but two agents of one
  user share a login. As written every unexpired claim is skipped for every request, and any
  session of the owner can release it. A claim token would allow renewal and safe release.
- [ ] Whether a claim can be renewed.
- [ ] Whether closing an issue ends its claim.
- [ ] How "oldest first" orders linked against unlinked issues, since a GitHub number and a
  creation date are not comparable.
- [ ] Whether a candidate both blocked and claimed counts in both counts, and whether the counts
  are reported when an issue is returned.
- [ ] Maximum sizes of the three label arrays.
- [ ] The default values of the two rate-limit variables.

## Required tests

- Each filter alone and combined; labels compared as [labels](labels.md) decides.
- `epic` includes nested descendants, also through an issue of another project, and not the `epic`
  issue itself.
- Blocked by an open blocker (same project, another project, unsynced); not blocked by a closed
  one; a cycle is never workable.
- Ordering with and without `priorityLabels`, and the tie-breaks.
- Empty response with both counts.
- Lease default, maximum and invalid values; expiry with a fake clock; release and
  `ISSUE_NOT_CLAIMED`; no marker and no `updated_at` change.
- Concurrent claiming requests never return the same issue `(db)`.
- `404` for an unknown repository, one with no project, another user's and a foreign `epic`.
- Rate limit, route access matrix, no GitHub call (static or fake), and the content canary.

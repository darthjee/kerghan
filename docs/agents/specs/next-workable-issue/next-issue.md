# Next workable issue: Next issue and claiming

Part of [the hub](specs.md). One route returns the next workable issue of a repository and can
claim it. Two others renew and release a claim. It reads [labels](labels.md), [parent/sub-issues](sub-issues.md)
and [#739's dependencies](../issue-dependencies/model.md).

The dependencies feature only records blockers and
[enforces nothing](../issue-dependencies/sync.md#scope-analysis-only-no-enforcement). This route
reads them to skip blocked issues. That rule is unchanged for every other action: closing,
reopening, editing, deleting and release behave the same whether an issue is blocked or not.

## Route

```text
POST /issues/next.json
POST /projects/:projectId/issues/:issueId/release.json
POST /projects/:projectId/issues/:issueId/claim/renew.json
```

All three follow [every route rule](../../backend/routes/issues.md#every-route): `POST`, `JwtGuard`,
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
- `labels`, `excludeLabels` and `priorityLabels` take at most 20 names each, with the input rules of
  [labels](labels.md#limits-and-errors): duplicates within one array answer `400`. An empty array
  equals an omitted one. A name in both `labels` and `excludeLabels` is allowed and matches nothing.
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
there is no cycle detection, as in #739. A dependency, label or parent not yet pulled from GitHub
is not seen.

## Ordering

1. With `priorityLabels`, issues carrying an earlier one come first; issues carrying none come
   last.
2. Then linked issues, by GitHub number ascending, before unlinked issues, by creation date.
3. Then internal id, so the answer is deterministic.

No ranking is stored. Selection is a bounded, user-scoped query over one project, on indexes.

## Claims

- A new table, `issues_claims`: `int` auto-increment `id` (never exposed), `uuid` (the public claim
  id, unique), `issue_id` (logical FK, unique), `expires_at`, `created_at`, with times from the
  injected `Clock`. An expired row counts as no claim and may be replaced, with a new claim id.
- **Claim id.** It is returned only by the `next.json` call that created the claim (and echoed by
  its renewal). Issue responses carry `claim: { expiresAt }` or `null`, never the id. The id is
  never logged.
- **Lease:** `leaseSeconds` is an integer from 1 to 86400, default 3600. Anything else answers
  `400 VALIDATION_FAILED`.
- **Atomic.** Selection and claim run in one transaction that locks the project row first, the
  module's [lock order](../../modules/issues/data-model.md#cleanup), so two requests never claim
  the same issue. Claim rows are written under the issue lock and follow that lock order.
- **A claim has no other holder than its id.** Every unexpired claim is skipped for every request,
  including the claimer's own.
- **A claim ends** when it is released, expires or its issue is closed. Every path that sets an
  issue to `closed` (edit, bulk close, sync pull) deletes its claim in the same transaction, so a
  reopened issue is not hidden by a stale claim. Label changes do not end a claim; the agent
  releases it.
- A claim only affects `next.json`. It does not block edits, state changes or deletion, and it is
  never synced to GitHub: it creates no marker and does not change `updated_at`.
- Claims are deleted with their issue, project or user.

### Release

`release.json` takes `{ claimId? }` and answers `200` with the issue, after the single access check.

- With `claimId`, a different current claim answers `409 ISSUE_CLAIM_MISMATCH`, so an agent whose
  lease expired cannot release another's claim.
- Without it, any session of the owner releases the claim (the UI button).
- With no unexpired claim: `409 ISSUE_NOT_CLAIMED`.

### Renewal

`claim/renew.json` takes `{ claimId, leaseSeconds? }`: `claimId` is required, and `leaseSeconds` has
the lease rules above.

- It sets `expiresAt` to now plus the lease and answers `200` with `claim: { id, expiresAt }`.
- An expired or absent claim answers `409 ISSUE_NOT_CLAIMED`; another claim answers
  `409 ISSUE_CLAIM_MISMATCH`.

#746 names only claim and release; renewal is added by this spec.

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
- `claim` is `{ id, expiresAt }` when this call claimed the issue, else `null`.
- `blockedCount` and `claimedCount` count the candidates left out for each reason. They cover all
  candidates and are reported also when an issue is returned. A candidate both blocked and claimed
  counts only as blocked.

## Access, credentials, rate limits and logging

- **Access:** every row is reached through the caller's own project. Another user's repository,
  project or issue is indistinguishable from a missing one. Admins have no extra access.
- **Credentials:** none. No GitHub call, no integration.
- **Rate limits:** a new per-user, in-memory fixed window as the module's
  [other limits](../../modules/issues/security.md#request-rate-limits), set by
  `KERGHAN_ISSUES_NEXT_MAX_PER_WINDOW` (default 60) and `KERGHAN_ISSUES_NEXT_WINDOW_MS` (default
  60000), checked after DTO validation and before any lookup. It answers
  `429 ISSUE_NEXT_RATE_LIMITED` with `Retry-After` and `retryAfterSeconds`, and a refused call
  claims nothing. Renew and release count in the `ISSUE_EDIT_RATE_LIMITED` window.
- **Logging:** internal ids and outcome only. Never a title, body, label name, repository name or
  claim id.

## Open questions

None.

## Required tests

- Each filter alone and combined; labels compared as [labels](labels.md) decides.
- Label arrays over 20 names and duplicates answer `400`; an empty array equals an omitted one; a
  name in both `labels` and `excludeLabels` matches nothing.
- `epic` includes nested descendants, also through an issue of another project, and not the `epic`
  issue itself.
- Blocked by an open blocker (same project, another project, unsynced); not blocked by a closed
  one; a cycle is never workable.
- Ordering with and without `priorityLabels`; linked by number before unlinked by creation date;
  the internal id tie-break.
- Empty response with both counts; counts reported with a returned issue; a blocked and claimed
  candidate counts only as blocked.
- Lease default, bounds and invalid values; expiry with a fake clock; no marker and no `updated_at`
  change.
- The claim id is returned by the claiming call only, and is in no issue response and no log.
- Release with the right, a wrong and no `claimId`; renewal extends the lease;
  `ISSUE_NOT_CLAIMED` and `ISSUE_CLAIM_MISMATCH` on both.
- Closing by edit, bulk close and sync pull deletes the claim; a reopened issue is workable; a
  label change keeps the claim.
- Concurrent claiming requests never return the same issue `(db)`.
- `404` for an unknown repository, one with no project, another user's and a foreign `epic`.
- Rate limits and their defaults, route access matrix, no GitHub call (static or fake), and the
  content canary.

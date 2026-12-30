# Issues and Projects API — Next issue and claims

Given one of the caller's repositories and a set of filters, return the next workable issue, so that a person or an agent can work on it, finish, and ask for the next one; optionally claim it. Back to the [Issues and Projects API](../issues.md) hub.

The dependencies feature only records blockers and enforces nothing. `next.json` reads them to skip blocked issues; closing, reopening, editing, deleting and release behave the same whether an issue is blocked or not.

## Route

| Action | Route | Body | Success |
|---|---|---|---|
| Next issue | `POST /issues/next.json` | below | `200` [response](#response) |
| Release | `POST /projects/:projectId/issues/:issueId/release.json` | `{ claimId? }` | `200` the [issue object](issues.md#issue-object) |
| Renew | `POST /projects/:projectId/issues/:issueId/claim/renew.json` | `{ claimId, leaseSeconds? }` | `200` `{ claim: { id, expiresAt } }` |

All three follow [every route rule](../issues.md#every-route): `POST`, `JwtGuard`, `OriginGuard`, `user-scoped` with `X-Skip-Cache` and `no-store`, never warmed by Navi. There is no screen for `next.json`: it is used through the API, with the session login.

`next.json` body:

| Field | Rule |
|---|---|
| `repository` | Required string, `owner/name`. |
| `labels` | Optional array of names: the issue has all of them. |
| `excludeLabels` | Optional array of names: the issue has none of them. |
| `epic` | Optional uuid of one of the caller's issues: only its descendants. |
| `priorityLabels` | Optional ordered array of names. |
| `claim` | Optional object, `{ leaseSeconds? }`. Present means claim the returned issue. |

- Every optional field rejects `null`.
- `repository` is resolved case-insensitively among the caller's own repository rows, with the `fullName` rules of the [repo ref](../issues.md#exposed-identifiers), then to the caller's live project on that row. An unknown repository, or one with no project of the caller, answers the same `404 NOT_FOUND` (`Project not found`).
- An `epic` that is not one of the caller's issues answers `404 NOT_FOUND` (`Issue not found`).
- `labels`, `excludeLabels` and `priorityLabels` take at most 20 names each, with the [label input rules](errors-and-validation.md#label-rules): duplicates within one array answer `400`. An empty array equals an omitted one. A name in both `labels` and `excludeLabels` is allowed and matches nothing.
- The route answers also while the repository is Unavailable.

## Filters and workable rule

An issue of the resolved project is a **candidate** when its stored state is `open`, it has every name in `labels`, none in `excludeLabels`, and, with `epic`, it is a descendant of it. Names are compared by [`labelKey`](../../../modules/issues/data-model.md#issues_labels).

A candidate is **workable** when it is:

- **not blocked:** no issue that blocks it has state `open`, wherever that blocker lives among the caller's projects, synced or local-only; and
- **not claimed:** it has no unexpired claim.

The state used is the one Kerghan stores. The route never calls GitHub; the caller refreshes the project through the manual sync, and a dependency, label or parent not yet pulled is not seen. A dependency cycle leaves its issues never workable.

### The `epic` filter

It covers **every descendant**, not only direct sub-issues, so nested epics work; the walk is bounded by the depth limit. The `epic` issue itself is not a candidate. The walk may pass through issues of the caller's other projects; only issues of the requested repository are candidates.

## Ordering

1. With `priorityLabels`, issues carrying an earlier one come first; issues carrying none come last.
2. Then linked issues, by GitHub number ascending, before unlinked issues, by creation date.
3. Then internal id, so the answer is deterministic.

No ranking is stored. Selection is a bounded, user-scoped query over one project.

## Response

```json
{
  "issue": null,
  "claim": null,
  "blockedCount": 2,
  "claimedCount": 1
}
```

- `issue` is the [issue object](issues.md#issue-object), or `null` when nothing is workable. That is a success, not an error.
- `claim` is `{ id, expiresAt }` when this call claimed the issue, else `null`.
- `blockedCount` and `claimedCount` count the candidates left out for each reason. They cover all candidates and are reported also when an issue is returned. A candidate both blocked and claimed counts only as blocked.

## Claims

A claim is an optional lease on an issue ([table](../../../modules/issues/data-model.md#issues_claims)).

- **Claim id.** It is returned only by the `next.json` call that created the claim, and echoed by its renewal. Issue objects carry `claim: { expiresAt }` or `null`, never the id. It is never logged.
- **Lease:** `leaseSeconds` is an integer from 1 to 86400, default 3600. Anything else answers `400 VALIDATION_FAILED`.
- **Atomic.** Selection and claim run in one transaction that locks the project row first, and the chosen issue is locked and checked again, so two requests never claim the same issue.
- **A claim has no holder other than its id.** Every unexpired claim is skipped for every request, the claimer's own included.
- **A claim ends** when it is released, expires or its issue is closed. Every path that sets an issue to `closed` (edit, bulk close, sync pull) deletes its claim in the same transaction, so a reopened issue is not hidden by a stale claim. Label changes do not end a claim.
- A claim only affects `next.json`. It does not block edits, state changes or deletion, and it is never synced to GitHub: it creates no marker and does not change `updatedAt`.

### Release

- With `claimId`, a different current claim answers `409 ISSUE_CLAIM_MISMATCH`, so an agent whose lease expired cannot release another's claim.
- Without it, any session of the owner releases the claim (the UI's "Release" button).
- With no unexpired claim: `409 ISSUE_NOT_CLAIMED`.

### Renewal

- `claimId` is required; `leaseSeconds` has the lease rules above. It sets `expiresAt` to now plus the lease.
- An expired or absent claim answers `409 ISSUE_NOT_CLAIMED`; another claim answers `409 ISSUE_CLAIM_MISMATCH`.

## Rate limits and logging

- `next.json` has its own per-user, in-memory fixed window, set by `KERGHAN_ISSUES_NEXT_MAX_PER_WINDOW` (60) and `KERGHAN_ISSUES_NEXT_WINDOW_MS` (60000), checked after DTO validation and before any lookup. It answers `429 ISSUE_NEXT_RATE_LIMITED` with `Retry-After` and `retryAfterSeconds`, and a refused call claims nothing.
- Release and renewal count in the `ISSUE_EDIT_RATE_LIMITED` window (weight 1), also before any lookup.
- Access and logging rules are in [security.md](../../../modules/issues/security.md#labels-sub-issues-bulk-import-and-next-issue).

> Folded from spec `docs/agents/specs/next-workable-issue/specs.md` by #752.

# Issue dependencies — GitHub sync

Part of [the hub](specs.md). Reuses the Issues module's existing two-way sync engine
([sync.md](../../modules/issues/sync.md)) as one more thing a per-link reconcile job syncs — this
adds no new job type, no new marker table and no new trigger.

## Scope: analysis only, no enforcement

This feature only detects and displays dependency state; it never changes what any other action is
allowed to do. Closing or reopening a blocked or blocking issue is never refused because of a
dependency, on either the Kerghan or the GitHub side, and no "fix this" action exists anywhere for a
dependency (not for a local-only edge, not for a failed push, not for a GitHub-side edge this sync
cannot represent). A problem is surfaced for a person to act on, never auto-corrected.

## When sync applies

A dependency is synced with GitHub only while **both** `blocked_issue_id` and `blocking_issue_id`
are linked Kerghan issues (an `issues_github_links` row each, any `status`). A dependency with one
or both sides unlinked is local-only: never pushed, never pulled, `synced_at` stays `NULL`
forever until both sides become linked.

GitHub's own dependency endpoints are keyed by the issue's **global numeric id**
(`github_issue_id`), already stored on `issues_github_links`
([data-model.md](../../modules/issues/data-model.md#issues_github_links)) — resolving it needs no
new storage. GitHub's `blocking` list (the reverse view) is never fetched: Kerghan already stores
every synced edge directed, so "what does issue X block" is always the local reverse query
([model.md](model.md)), never a GitHub call.

## GitHub-service operations (Integrations module)

Added to the existing GitHub service/writer
([github-service/issues.md](../../modules/integrations/github-service/issues.md)), under the same
credential boundary — the owner's credential, inside the Integrations module, never from the
frontend:

| Operation | Service | Request | Used for |
|---|---|---|---|
| `getBlockedBy(userId, integrationId, repo, number)` | `IntegrationsGithubService` (read-only) | `GET /repos/{owner}/{repo}/issues/{number}/dependencies/blocked_by` | Pull: reconcile GitHub's current blockers against local rows |
| `addBlockedBy(userId, integrationId, repo, number, blockingGithubIssueId)` | `IntegrationsGithubIssueWriter` | `POST /repos/{owner}/{repo}/issues/{number}/dependencies/blocked_by` body `{ issue_id }` | Push: a new local edge |
| `removeBlockedBy(userId, integrationId, repo, number, blockingGithubIssueId)` | `IntegrationsGithubIssueWriter` | `DELETE /repos/{owner}/{repo}/issues/{number}/dependencies/blocked_by/{issue_id}` | Push: a removed local edge |

`repo`/`number` are the **blocked** issue's — GitHub's path is always scoped to the blocked side;
the blocking side is named only by its global id, in the body (`POST`) or the path tail (`DELETE`).

**GitHub App permission (unverifiable from the public docs alone).** GitHub's REST reference for
these endpoints documents no explicit fine-grained-token or GitHub App permission — only generic
`401`/`403`/`404`/`422` responses, no permission table (checked directly against
`docs.github.com/en/rest/issues/issue-dependencies`). Working assumption: the same `issues: write`
set `updateIssue` already requires ([github-service/issues.md](../../modules/integrations/github-service/issues.md#github-app-token-permissions)).
This gets confirmed empirically, not from reading docs further: the new dependency contract spec
(below) gets the same **opt-in live mode** `github-issue-redirect.contract.spec.ts` already has,
gated by `KERGHAN_GITHUB_CONTRACT_LIVE=1` and friends. If `issues: write` turns out insufficient,
the required permission is added to `github-installation-permissions.ts`'s existing sets and this
file is updated in the same PR (an ordinary "spec changes in an implementation PR", not a new
enhancement issue).

`getBlockedBy` is a read and mints with `{ issues: read, metadata: read }`; the `issues: write`
working assumption applies to `addBlockedBy` and `removeBlockedBy`. A pull retries only transient
failures (timeout, network error, `5xx`). A create refused as unprocessable that GitHub already
lists counts as synced. A queued removal is discarded when the pair is added again or either side is
unlinked.

## Push: local edge → GitHub

Adding or removing a dependency where both sides are (or become) linked bumps the **blocked**
issue's link's existing pending-write marker — the same `issues_pending_writes` coalesced marker
used for title/body/state ([data-model.md](../../modules/issues/data-model.md#issues_pending_writes)),
reused as-is: no second marker table for dependencies.

- **Creation while both linked:** the `INSERT` and the marker bump happen in the same transaction
  as the dependency row insert, exactly like a field edit today.
- **Creation while one side unlinked:** the row is inserted with no marker bump (nothing to push
  yet). When the missing side's link transitions to `linked`, the transition scans that issue's
  unsynced dependencies (`synced_at IS NULL`, `sync_failed_reason IS NULL`) for ones whose
  counterpart is now also linked, and bumps the blocked issue's marker for each.
- **Removal:** the row delete and the marker bump happen in the same transaction, whether or not
  `synced_at` was ever set (a push that never confirmed still needs a best-effort `DELETE` in case
  it actually landed).
- **The reconcile job**, when it runs for a link, now also diffs that issue's dependency rows
  (as blocked side) against `synced_at`/`sync_failed_reason` to find edges to push, in addition to
  its existing title/body/state diff against the base snapshot. Same compare-and-clear discipline:
  an edit that lands mid-push re-enqueues, exactly as E13 of
  [edge-cases.md](../../modules/issues/edge-cases.md) already describes for fields.
- **At push time**, both sides are re-checked still linked; if not, the push is skipped this cycle
  (it re-enqueues once both are linked again — no error, no `sync_failed_reason`).
- **Outcomes:** `201`/`200` → set `synced_at` (creation) or delete the row for real (removal,
  already deleted locally; `404` on `DELETE` is treated as success — already gone). `403`/`422`
  after exhausting the same retry budget as the rest of the module
  (`KERGHAN_ISSUES_SYNC_MAX_RETRIES`/`KERGHAN_ISSUES_SYNC_COOLDOWN_MS`, no new env var) →
  `sync_failed_reason` = `forbidden` or `validation_failed`; `retries_exhausted` once the budget is
  used up on a transient failure (`5xx`, timeout, network error). Rate limiting reuses the same
  `retryAfterSeconds`/cooldown handling as every other GitHub call this module makes.

## Failure is per-edge

A dependency's `sync_failed_reason` never touches its link's own `status`/`status_reason`. An
issue whose dependency push is stuck in `sync_failed_reason` keeps syncing its title, body and
state normally, and keeps pushing/pulling its *other* dependencies normally — the two are
independent, unlike a link-level `sync_failed` which pauses every field of that issue.

## Pull: GitHub → local edge

Whenever the reconcile job for a link runs (any trigger, T1–T6), it also calls `getBlockedBy` for
that issue and reconciles the result against local rows where that issue is the blocked side:

- A GitHub-side blocker not represented locally: if the blocking GitHub issue maps (by
  `github_issue_id`) to one of this user's other linked Kerghan issues, create the local row with
  `synced_at` set immediately (it is already confirmed present on GitHub). Otherwise (the blocking
  issue has no matching Kerghan issue at all) it is **not representable** and is silently ignored —
  the "ghost dependency" case #739 already ruled out of scope.
- A local row with `synced_at` set that GitHub no longer lists: delete it locally — GitHub's
  current state wins, the same "GitHub's values win" precedent used for link creation/attach
  ([github-link.md](../../modules/issues/github-link.md)). No confirmation step: ongoing two-way
  sync for every other field already works this way (confirmation is only needed once, at link
  creation).
- A local row still pending push (`synced_at IS NULL`, no failure) is left alone by the pull —
  the push and pull are two sides of the same reconcile call, not a race (the module's existing
  compare-and-clear already covers a push landing mid-pull, E13-style).

## Tests

- **Fake and builders:** extend `FakeIntegrationsGithubService`/its writer view with the three new
  operations, and the builders in `tests/support/github-issue-builders.ts`.
- **Fidelity contract spec:** a new spec alongside
  `integrations-github.contract.issues.spec.ts`, covering `getBlockedBy`/`addBlockedBy`/
  `removeBlockedBy` against the real `fetch` level, with the same opt-in live mode as
  `github-issue-redirect.contract.spec.ts` to confirm the GitHub App permission.

## Required tests

- Push only when both sides are linked; local-only otherwise; backfilled once the second side
  links.
- The blocked issue's marker is bumped on dependency create/remove, coalesced with a concurrent
  field edit's marker bump (same row, same transaction semantics).
- A push re-checks both sides linked; skips (no failure) if either dropped link in the meantime.
- `sync_failed_reason` on a dependency never flips its link's `status`, and that issue's field sync
  keeps running `(db)`.
- Retry budget and rate-limit handling match the rest of the module exactly (same config keys).
- Pull creates a local row for a GitHub blocker that maps to a linked Kerghan issue, ignores one
  that doesn't, and removes a local `synced_at` row GitHub no longer lists.
- No call to `GET .../dependencies/blocking` anywhere in the implementation (`blocking` is always
  the local reverse query).

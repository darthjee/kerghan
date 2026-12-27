# Issue: Refine the spec: next-issue selection and claiming

**Spec hub:** [docs/agents/specs/next-workable-issue/specs.md](docs/agents/specs/next-workable-issue/specs.md)

## Description
To settle: the route and payload, filter and ordering rules, the atomic claim and its release and expiry, the empty-queue response, rate limits, and how bulk import and manual refresh keep the queue current.

This issue refines the spec for #746. The spec hub is the path in this issue's `**Spec hub:**` pointer. Read the hub first; it is the source of truth.

- Refine the part or parts named below, in place, in the hub's directory:
  - The next-issue API and claiming part.
  - The bulk import part.

- Keep the hub's `## Fold map` in step with the changes: every part or section keeps a destination, or `drop`.
- If this is the enhancement that closes last, set the hub's `Status` to `Ready`. Leave it `Drafting` otherwise.

## Problem
`next-issue.md` and `import.md` still list open questions (claim holder, renewal, ordering ties, counts, limits, how the import runs, parent and blocker data of imported issues, re-import of unlinked issues), so the implementation issues cannot be split from the spec.

## Expected Behavior
- The named parts are refined and consistent with the rest of the hub.
- The `## Fold map` still covers every part and section.
- The hub's `Status` is `Ready` only once the last enhancement has closed.
- Neither part has an open question left.

## Solution
These settle every open question of `next-issue.md` and `import.md`. Write them into those parts, replace both "Open questions" sections with "None.", and keep the rest of the hub consistent.

### Claims

- **Claim id.** A claim has a public uuid, returned only by the `next.json` call that created it: `claim: { id, expiresAt }`. Issue responses carry `claim: { expiresAt }` only, never the id. The id is never logged.
- **Skipping is unchanged.** Every unexpired claim is skipped for every request, including the claimer's own.
- **Release** (`release.json`, body `{ claimId? }`): with `claimId`, a different current claim answers `409 ISSUE_CLAIM_MISMATCH`, so an agent whose lease expired cannot release another's claim. Without it, any session of the owner releases the claim (the UI button). No unexpired claim: `409 ISSUE_NOT_CLAIMED`.
- **Renewal.** New route `POST /projects/:projectId/issues/:issueId/claim/renew.json`, body `{ claimId, leaseSeconds? }` (`claimId` required; same lease rules). It sets `expiresAt` to now plus the lease and answers `200` with `claim: { id, expiresAt }`. `409 ISSUE_NOT_CLAIMED` when expired or absent, `409 ISSUE_CLAIM_MISMATCH` for another claim. This adds to #746, which names only claim and release.
- **Lease:** integer from 1 to 86400 seconds, default 3600.
- **Closing ends the claim.** Every path that sets an issue to `closed` (edit, bulk close, sync pull) deletes its claim in the same transaction, so a reopened issue is not hidden by a stale claim. Label changes do not end a claim; the agent releases it.
- Claim rows are written under the issue lock and follow the module lock order.

### Next issue

- **Ordering:** priority labels first. Then linked issues by GitHub number ascending, before unlinked issues by creation date. Then internal id.
- **Counts:** `blockedCount` and `claimedCount` cover all candidates and are reported also when an issue is returned. A candidate both blocked and claimed counts only as blocked.
- **Label arrays:** `labels`, `excludeLabels` and `priorityLabels` take at most 20 names each, with the label input rules (duplicates within one array answer `400`). An empty array equals an omitted one. A name in both `labels` and `excludeLabels` is allowed and matches nothing.
- **Rate limits:** `KERGHAN_ISSUES_NEXT_MAX_PER_WINDOW` default 60, `KERGHAN_ISSUES_NEXT_WINDOW_MS` default 60000. Renew and release count in the `ISSUE_EDIT_RATE_LIMITED` window.
- A dependency, label or parent not yet pulled from GitHub is not seen: the route answers from stored data.

### Import execution

- **Worker job**, not in the request: `issues.import`, params `{ projectId }` only, run through `WorkersService`, with no automatic retry. A repeat of the import is the retry.
- **State:** a new table with one row per project: state (`running`, `done`, `failed`), `imported`, `skipped`, `capReached`, failure reason, retry time, `startedAt`, `finishedAt`, heartbeat.
- **Routes:** `import-open.json` answers `202 { import }`, or `200 { import }` when a run is already going (one run per project, claimed atomically). `POST /projects/:projectId/issues/import-open/status.json` answers `{ import }`, `null` when never run.
- **Failure reasons:** rate limited (with the retry time, no auto-resume), credential unusable, GitHub unavailable, repository unavailable, repository changed, interrupted. What was written stays.
- **Restart:** a `running` row whose heartbeat is older than a fixed lease reads as `failed` `interrupted` and can be started again. Nothing is re-run at boot.
- The refusals before any GitHub call stay as specified. GitHub failures and counts are reported by the status route, not by `import-open.json`.

### Listing

- `GET /repos/{owner}/{name}/issues?state=open&sort=created&direction=asc&per_page=100&page=N`. It is page-based, returns labels, and includes pull requests (entries with a `pull_request` key, skipped).
- Page URLs are built by Kerghan from `page`; the `Link` header is read only for `rel="next"`, as in the repository listing. No address from GitHub is followed.
- The response size cap must fit a full page of 100 maximum-size issues.
- One transaction per page, under the project row lock.
- **At the cap the oldest issues are kept** (the ascending order), matching the default ordering. Listing stops and `capReached` is set.
- An issue that shifts pages while the listing runs may be missed; the next run picks it up.

### Parent and blocked-by data of imported issues

- After the run ends, one reconcile is enqueued for each **newly created** link whose listing entry has a parent (`parent_issue_url`) or a blocker (`issue_dependencies_summary` `blocked_by` or `total_blocked_by` above zero). When those fields are absent from the answer, the reconcile is enqueued anyway. Other new links need none.
- Enqueuing after the run lets both sides of a relationship be linked. It uses the per-link dedupe and the per-integration pause.
- The fields are only a hint for enqueuing; the reconcile stays the source of the relationships. The contract spec records them.
- **Accepted window:** until those reconciles finish, `next.json` may treat such an issue as not blocked.

### Unlinked issues are not re-imported

- Unlinking records the GitHub issue id as skipped for that project, in a new small table unique on (`project_id`, `github_issue_id`).
- Bulk import and project refresh skip recorded ids (counted in `skipped`).
- A single import or attach by number still works and removes the record.
- Records are deleted with their project and on `user.deleted`. Deleting the kept Kerghan issue does not remove them.

### Project refresh

- `refresh.json` enqueues the reconciles as today, then starts the same `issues.import` job; its response gains `import`. A listing failure never affects the reconciles.
- **Cooldown:** refresh starts no new import when the last successful one finished under 60 seconds ago, mirroring the fresh skip. No new rate limit or `429`. A full project is not listed.
- The explicit `import-open.json` has no cooldown; it counts once in the link window.
- A project with no links is listed too, as already specified.

### Unlink all

- No project-level "unlink all": it is outside #746.

### Scope of the spec edit

- `next-issue.md` and `import.md`, with their required tests.
- `frontend.md`: the import button shows the running state, polls the status route, and shows imported, skipped, cap and failure results; a refresh shows the same state.
- The hub: scope and revisited decisions for renewal, the worker import and the skip record; the `## Fold map` rows for any new section.
- This is the last enhancement (#748 and #749 are closed), so set the hub's `Status` and its row in `docs/agents/specs.md` to `Ready`.

### Import job details

- The job applies the reconcile's guards before any GitHub call: the project is live (otherwise a silent no-op), the owner is approved, the repository is not Unavailable, and an integration resolves. A paused integration ends the run as rate limited.
- The heartbeat is updated with each page.
- `imported` counts created issues. `skipped` counts already linked and recorded-skip issues. Pull requests are not counted.
- State rows are deleted with their project and on `user.deleted`.
- In the `refresh.json` response, `import` is the project's current import state, or `null` when it never ran (a full project that was never imported, for instance).

### Dependencies

Blocked by the generation sub-issue of this split: the spec hub must exist.

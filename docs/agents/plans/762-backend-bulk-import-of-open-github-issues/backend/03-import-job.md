# Import job and page writer

`issues.import`: params `{ projectId }` only, `maxRetries` without any automatic retry (check how `deku-swarm` treats `0` or `1`), registered beside the reconcile job.

Run:
1. Claim the row atomically (`claimed_at IS NULL` and `state = running`); otherwise do nothing. Keep its `startedAt` as the run token.
2. Guards with no GitHub call: project not live is a silent no-op; unapproved owner ends `interrupted`; Unavailable repository ends `repository_unavailable`; a full project ends `done` with `capReached`; `IssueCandidates` with none ends `credential_unusable`; all candidates paused ends `rate_limited` with the earliest reset.
3. Walk the pages with no lock held. Credential failures fall back to the next candidate. `rate_limited` pauses the integration (`IssueRateLimitPauses.pause`) and sets `retryAt`.
4. Failure mapping: `401`, non-rate-limit `403`, unusable integration → `credential_unusable`; `404`, `410`, `301` → `repository_unavailable`; anything else → `github_unavailable`; an internal error → `interrupted`.
5. Each page is one transaction under the project row lock: check the row is still `running` with the same `startedAt` (else stop), the project is live and its repository unchanged (`repository_changed`); read linked ids and skips; write each new issue (issue, labels, link with base, `etag` `NULL`, no marker) in a savepoint so a duplicate link is a skip with no orphan; respect the cap; update counts and heartbeat.
6. `capReached` only when an importable issue cannot be created (refused in this page, or full with a next page).
7. When the run ends `done` or `failed`, enqueue a reconcile (`IssueReconcileQueue`) for each new link with `needsReconcile`.

Nothing runs at boot. Logs carry internal ids, outcome kind and counts only.

Tests: the spec's "Required tests" for the run, plus superseded job, second job on a claimed run, each failure mapping, duplicate race `(race)`, exact-cap boundary, log canary.

Relies on: [import.md](../../../specs/next-workable-issue/import.md#execution), [import rules](../../../specs/next-workable-issue/import.md#import-rules)

## Files to Change
- `backend/src/issues/jobs/issues-import.job.ts` — new.
- `backend/src/issues/issue-import-runner.ts`, `issue-import-page-writer.ts`, `issue-import-failures.ts` — new.
- `backend/src/issues/issues-sync.bootstrap.ts` (or a new import bootstrap), `issues.module.ts`.
- `backend/src/issues/tests/` — specs and support.

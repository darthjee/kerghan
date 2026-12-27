**Spec hub:** [docs/agents/specs/next-workable-issue/specs.md](docs/agents/specs/next-workable-issue/specs.md)

## Context

Issues are imported one at a time, so the queue behind the next-workable-issue route stays incomplete. This imports a repository's open GitHub issues in one action.

This issue implements part of the spec for #751. The spec hub is the path in this issue's `**Spec hub:**` pointer. The hub is the technical source of truth: where it and this issue disagree on technical detail, the hub wins.

**Implements:** [import.md](docs/agents/specs/next-workable-issue/import.md)

## What to do

- Add the `import-open.json` and `import-open/status.json` routes, the `issues.import` worker job and the `issues_imports` table.
- Add the listing operation on `IntegrationsGithubService`.
- Record unlinked issues in `issues_import_skips`.
- Make the project refresh start the import and return `import`.
- Enqueue reconciles for new links with a parent or blockers.

- Carry the `**Implements:**` links above to the hub sections this issue implements.

## Acceptance criteria

- Behaves as [import.md](docs/agents/specs/next-workable-issue/import.md) describes.
- The tests in its "Required tests" section pass.

## Dependencies

Blocked by the labels sub-issue (imported issues carry labels) and the parent and sub-issues sub-issue (its reconcile hints).

## Scope boundaries

- **In:** the backend of [import.md](docs/agents/specs/next-workable-issue/import.md): both routes, the job, the two tables, the listing operation, the project refresh change, the skip record on unlink and its removal on single import and attach, and the cascades on project deletion and `user.deleted`.
- **Out:** any UI (frontend sub-issue), `next.json` and claiming, a "unlink all", periodic sync or webhooks, a new rate limit, automatic retry or resume of a run.

## Decisions filling gaps in the hub

These add detail the hub leaves open. They do not override it.

### One run at a time

- A run is started under the project row lock (insert or update of the project's `issues_imports` row); the job is enqueued after the commit.
- The stale-heartbeat lease is a fixed **5 minutes**.
- The job claims the row atomically (a `claimed_at` column, cleared by each new start), so only one job works on a run, even when a job queued longer than the lease was started a second time.
- Each page transaction re-checks, under the project lock, that the row is still `running` with the same `startedAt`. A superseded job stops without writing.
- A row read as `interrupted` is computed on read; `finishedAt` stays `null`.

### Failures and guards

- Listing answers map as: `401` or a non-rate-limit `403` to `credential_unusable`; `404`, `410` (issues disabled) or `301` to `repository_unavailable`; any other unexpected answer, a redirect not followed, an over-size or non-array body to `github_unavailable`. Credential side effects and the rate-limit pause follow the existing runner.
- An unexpected internal error ends the run as `interrupted`.
- An unapproved owner ends the run as `interrupted` with no GitHub call, instead of leaving it `running` until the lease. A deleted project stays a silent no-op.
- A listing entry that cannot be parsed (for example an over-long title or body) is ignored, neither imported nor counted in `skipped`, so one bad issue never blocks the import. Only the count is logged.

### Writing a page

- Already linked ids and recorded skips are read inside the page transaction, so an unlink during the run is respected.
- Each issue is written in a nested transaction (savepoint), so a duplicate-link race skips that issue without leaving an orphan issue row.
- `capReached` is set only when an importable issue cannot be created: one refused in the current page, or the project becomes full while a next page exists. A project that filled between the request and the job ends `done` with `capReached`, with no GitHub call.
- Reconciles for the new links with a hint are enqueued when the run ends, `done` or `failed`. A crash loses them; the next project refresh reconciles every link.

### Listing size cap

- `ISSUE_LIST_MAX_BYTES` = 100 × the single-issue cap (512 KiB) = 50 MiB. Accepted: it is a worst-case bound, one listing per busy worker (default pool of 3).

## Edge cases

- Exactly the cap with nothing left: `capReached` stays `false`.
- Single import or attach during a run: serialized by the project lock within a project; across projects the unique index decides and it counts as a skip.
- A repository change during a run ends it `repository_changed`; skip records stay (they are keyed by GitHub issue id, so they are inert for another repository).

## Backward compatibility

- `refresh.json` only gains `import`; `enqueued` and `skippedFresh` are unchanged.
- Two new tables, no change to existing data.
- Issues unlinked **before** this release have no skip record, so a later import can bring them back as new Kerghan issues (the kept one stays). There is no unlink history to backfill from.

## Testing strategy

The hub's "Required tests", plus: a superseded job stops writing; a second job for a claimed run does nothing; each listing status mapping; an unparseable entry is ignored; a duplicate-link race leaves no orphan issue; `capReached` at the exact-cap boundary.

## Performance and security

- A run holds one worker for its whole duration; reconciles share the rest of the pool.
- Access, credential, rate-limit and logging rules are the hub's. Both routes send `X-Skip-Cache`, like the other user-scoped routes.

# Next workable issue: Bulk import

Part of [the hub](specs.md). The user imports a repository's open GitHub issues into its project in
one action. This revisits existing decisions: bulk import is out of scope in v1 and import is one
issue at a time ([GitHub link](../../modules/issues/github-link.md#creating-a-link)).

The same rules also assume one link is created at a time, and reject a project-level "unlink all"
on that basis ([unlinking](../../modules/issues/github-link.md#unlinking)). This feature ends that
assumption; see [Unlink all](#unlink-all).

## Routes

```text
POST /projects/:projectId/issues/import-open.json
POST /projects/:projectId/issues/import-open/status.json
```

Both follow [every route rule](../../backend/routes/issues.md#every-route) and take no body: the
repository is always the project's.

- `import-open.json` answers `202 { import }` when it starts a run, or `200 { import }` when a run
  is already going. There is one run per project, claimed atomically.
- Refusals before any GitHub call, with the existing codes: DTO validation (`400`), rate limit
  (`429 ISSUE_LINK_RATE_LIMITED`), access check (`404`), `409 ISSUES_LIMIT_REACHED` when the project
  is full, `409 PROJECT_HAS_NO_REPOSITORY`, `409 PROJECT_REPOSITORY_UNAVAILABLE`.
- GitHub failures and result counts are not in this response: the status route reports them.
- `status.json` answers `{ import }`, with `null` when the project was never imported.
- The `import` object is `{ state, imported, skipped, capReached, failureReason, retryAt,
  startedAt, finishedAt }`, with `state` one of `running`, `done`, `failed`.

## Execution

- The import runs in a worker job, `issues.import`, not in the request. Its params are
  `{ projectId }` only. It runs through `WorkersService` with **no automatic retry**: a repeat of
  the import is the retry.
- **State:** a new table, `issues_imports`, with one row per project: `state`, `imported`,
  `skipped`, `capReached`, failure reason, retry time, `startedAt`, `finishedAt` and a heartbeat.
  The heartbeat is set when the run is claimed and updated with each page.
- `imported` counts created issues. `skipped` counts already linked issues and
  [recorded skips](#unlinked-issues). Pull requests are not counted.
- **Guards**, those of the [reconcile](../../modules/issues/sync.md#job), before any GitHub call:
  the project is live (otherwise a silent no-op), the owner is approved, the repository is not
  Unavailable and an integration resolves. A paused integration ends the run as rate limited.
- **Failure reasons:**

  | `failureReason` | When |
  | --- | --- |
  | `rate_limited` | GitHub's rate limit or a paused integration. `retryAt` holds the reset; there is no auto-resume. |
  | `credential_unusable` | No integration resolves, or the credential is refused. |
  | `github_unavailable` | Timeout, network error or `5xx`. |
  | `repository_unavailable` | The repository is Unavailable. |
  | `repository_changed` | The project's repository changed during the run (E62). |
  | `interrupted` | The run stopped without finishing (below). |

  What was written stays.
- **Restart:** a `running` row whose heartbeat is older than a fixed lease reads as `failed`
  `interrupted` and can be started again. Nothing is re-run at boot.
- State rows are deleted with their project and on `user.deleted`.

## Listing

- `GET /repos/{owner}/{name}/issues?state=open&sort=created&direction=asc&per_page=100&page=N`. It is
  page-based, returns labels, and includes pull requests (entries with a `pull_request` key), which
  are skipped.
- Kerghan builds each page URL from `page`. The `Link` header is read only for `rel="next"`, as in
  the repository listing. No address from GitHub is followed.
- The response size cap must fit a full page of 100 maximum-size issues.
- Each page is written in one transaction, under the project row lock.
- An issue that shifts pages while the listing runs may be missed; the next run picks it up.

## Import rules

The rules of the single import apply to each issue.

- Only **open** GitHub issues are imported.
- Pull requests are skipped (E3).
- A GitHub issue this user already linked, in any project, is skipped. The unique index decides
  races, and a duplicate is a skip, not a failure.
- A GitHub issue [unlinked](#unlinked-issues) from this project is skipped.
- The issue cap (`KERGHAN_ISSUES_MAX_ISSUES_PER_PROJECT`) is respected under the project row lock.
  **The oldest issues are kept** (the ascending listing), matching the
  [default ordering](next-issue.md#ordering): at the cap the listing stops, `capReached` is set, and
  what was already written stays.
- Each issue gets GitHub's title, body, state and labels; the base snapshot equals them; the link
  is `linked` with `etag` `NULL`. No marker is created and nothing is written to GitHub.
- No GitHub call is made while a lock is held. Writing is under the project row lock, with the
  repository re-checked (failure reason `repository_changed`, E62).
- Running it again imports only what is new, so a partial import is finished by repeating it.

## Relationship data of imported issues

The listing does not bring [parents](sub-issues.md) or blockers, so the reconcile fetches them.

- After the run ends, one reconcile is enqueued for each **newly created** link whose listing entry
  has a parent (`parent_issue_url`) or a blocker (`issue_dependencies_summary` `blocked_by` or
  `total_blocked_by` above zero). When those fields are absent from the answer, the reconcile is
  enqueued anyway. Other new links need none.
- Enqueuing after the run lets both sides of a relationship be linked. It uses the
  [per-link dedupe](../../modules/issues/sync.md#queued-jobs-are-deduplicated-per-link) and the
  per-integration pause.
- The fields are only a hint for enqueuing; the reconcile stays the source of the relationships. The
  contract spec records them.
- **Accepted window:** until those reconciles finish, `next.json` may treat such an issue as not
  blocked.

## Unlinked issues

An issue the user unlinked and kept in Kerghan is not imported again.

- A new table, `issues_import_skips`: `int` auto-increment `id` (never exposed), `project_id`,
  `github_issue_id`, unique on (`project_id`, `github_issue_id`).
- [Unlinking](../../modules/issues/github-link.md#unlinking) records the GitHub issue id as skipped
  for that project, in the unlink's transaction.
- Bulk import and project refresh skip recorded ids, counted in `skipped`.
- A single import or attach by number still works and removes the record.
- Records are deleted with their project and on `user.deleted`. Deleting the kept Kerghan issue does
  not remove them.

## Project refresh

The existing project refresh (`refresh.json`, T3) also picks up new open issues, with the rules
above.

- It enqueues the reconciles as today, then starts the same `issues.import` job. A listing failure
  never affects the reconciles.
- Its response gains `import`: the project's current import state, or `null` when it never ran.
- A project with no links is listed too. A full project is not listed.
- **Cooldown:** refresh starts no new import when the last successful one finished under 60 seconds
  ago, mirroring the fresh skip. There is no new rate limit or `429`.
- The explicit `import-open.json` has no cooldown.

## Unlink all

There is no project-level "unlink all": it is outside #746.

## Access, credentials, rate limits and logging

- **Access:** the module's single access check on both routes; imported issues belong to the path's
  project.
- **Credentials:** a new listing operation on the `GET`-only `IntegrationsGithubService`, with the
  project owner's integration chosen as in
  [integration selection](../../modules/issues/sync.md#integration-selection) and a GitHub App
  token of `{ issues: read, metadata: read }`. The path comes from the stored repository row. No
  redirect or pagination address off `https://api.github.com` is followed, and none gets the
  credential.
- **Rate limits:** one `import-open.json` call counts once in the link window
  (`KERGHAN_ISSUES_LINK_MAX_PER_WINDOW`). A GitHub rate limit follows the per-integration pause.
- **Logging:** internal ids, outcome kind and counts only. Never a title, body, label name,
  owner/name or URL.

## Open questions

None.

## Required tests

- Pull requests, closed issues, already linked and unlinked-and-recorded issues are skipped and
  counted as stated; a second run imports only new ones.
- The cap keeps the oldest issues, sets `capReached` and is never overshot, also with concurrent
  creations `(db)`.
- A concurrent single import of the same issue yields one link and no error `(race)`.
- Values, labels and base snapshot are GitHub's; no marker and no GitHub write.
- Each refusal, with no GitHub call for a full project, no repository or an Unavailable one.
- `202` on start, `200` while running, and one run per project also under concurrent calls `(db)`.
- Job params are `{ projectId }` only, with no automatic retry; each guard and each failure reason;
  a stale heartbeat reads as `interrupted` and the import can be started again; nothing runs at boot.
- The status route: `null` when never run, and counts, cap and failure results.
- Reconciles are enqueued after the run, only for new links with a parent or blocker hint, and for
  all of them when the fields are absent.
- Unlinking records the skip; a single import or attach removes it; deleting the kept issue does not.
- A project refresh reconciles existing links and starts the import, with `import` in the response,
  the 60-second cooldown, a full project not listed, and a listing failure leaving the reconciles.
- State and skip rows are deleted with their project and on `user.deleted` `(db)`.
- Pagination never follows an address off `api.github.com`; contract spec for the listing, its page
  size cap and the relationship fields.
- Route access matrix, link rate-limit window, and the content canary in logs.

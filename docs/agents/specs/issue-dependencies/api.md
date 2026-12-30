# Issue dependencies — API

Part of [the hub](specs.md). Four new routes, nested under the existing issue routes, plus one
[cross-project title search](#cross-project-title-search) for the picker, following the
module's `POST` + verb-suffix `.json` convention and every other "Every route" rule
([routes/issues.md](../../backend/routes/issues.md#every-route)) unchanged: `JwtGuard`, `OriginGuard`,
`user-scoped` cache class, `X-Skip-Cache`/`no-store` on every response, `ParseUUIDPipe` on path ids,
thin controllers.

## Scope: analysis only, no enforcement

Same rule as [sync.md](sync.md#scope-analysis-only-no-enforcement): these routes only read and
write the dependency relationship itself. No existing route's behavior changes because of a
dependency — closing/reopening an issue, deleting a project, anything else — is unaffected by
whether it is blocked or blocking.

## Routes

```text
POST /projects/:projectId/issues/:issueId/blocked-by.json          (list)
POST /projects/:projectId/issues/:issueId/blocked-by/add.json      (body: { blockingIssueId })
POST /projects/:projectId/issues/:issueId/blocked-by/remove.json   (body: { blockingIssueId })
POST /projects/:projectId/issues/:issueId/blocking.json            (list, read-only)
```

`:issueId` is the **blocked** issue in every route above (`blocking.json` lists what it blocks,
read-only — there is no `blocking/add.json`/`remove.json`, mirroring GitHub's own API: only the
"blocked by" direction is written, the "blocking" direction is always a reverse read).

`blockingIssueId` (body, `add`/`remove`) is the **other** issue's public uuid — never an internal
or GitHub id, per [Exposed identifiers](../../backend/routes/issues.md#exposed-identifiers) — and
may belong to a different project of the same caller.

## Cross-project title search

```text
POST /issues/search.json                                           (body: { search?, page?, perPage? })
```

Feeds the frontend's "Add a dependency" picker ([frontend.md](frontend.md#issue-page-the-blocked-by-panel)):
a title search over the caller's own issues, open and closed, across every live project. It is the one
issue route not nested under a project.

- `search`, `page` and `perPage` take the validation and defaults of the issue listing (`search`
  trimmed, at most 100 characters, case-insensitive literal LIKE-escaped substring of the title;
  `page` 1; `perPage` 50, maximum 100). No `state` filter.
- `200` `{ issues, pagination }`, each row `{ id, title, state, projectId, projectName }` (public
  uuids only, never a body), ordered `created_at` desc then `id` desc. No match, a page past the end
  or no projects answers an empty list.
- No rate limit, like the other reads.

## Dependency object

Each list route (`blocked-by.json`, `blocking.json`) returns an array of:

```json
{
  "issue": { "id": "<uuid>", "title": "…", "state": "open", "projectId": "<uuid>" },
  "createdAt": "…",
  "syncState": "local" | "pending" | "synced" | "failed",
  "syncFailedReason": "retries_exhausted" | "forbidden" | "validation_failed" | null
}
```

`syncState` is derived, never stored verbatim: `local` (one or both sides unlinked), `pending`
(both linked, `synced_at IS NULL`, no failure), `synced` (`synced_at` set), `failed`
(`sync_failed_reason` set). `syncFailedReason` is `null` unless `syncState` is `failed`.

`add.json`/`remove.json` both return the full, refreshed `blocked-by.json` shape (an array) plus
`blockedByCount`, so the caller never needs a second read after a write.

## Issue object

Additive only, on every existing route that already returns an issue (`show.json`, the list,
`create.json`, `edit.json`, …): two new counts, `blockedByCount` and `blockingCount`
([model.md](model.md)). No existing field changes shape.

## Errors

New codes, following the catalogue style of
[errors-and-validation.md](../../backend/routes/issues/errors-and-validation.md) exactly (one file
per domain — these join `issue-dependency-http-errors.ts`):

| Status | Code | Message | `meta` | Where |
|---|---|---|---|---|
| `404` | `NOT_FOUND` (existing) | `Issue not found` | | `:issueId`, or `blockingIssueId` not the caller's own (same message, so a foreign id reveals nothing more than a missing one) |
| `422` | `ISSUE_SELF_DEPENDENCY` | `An issue cannot be blocked by itself` | | `add`: `blockingIssueId = issueId` (style precedent: `422 GITHUB_ISSUE_IS_PULL_REQUEST`, no `meta`) |
| `409` | `ISSUE_DEPENDENCY_ALREADY_EXISTS` | `This dependency already exists` | `issueId`, `blockingIssueId` | `add` on a duplicate pair (style precedent: `409 GITHUB_ISSUE_ALREADY_LINKED`) |
| `409` | `ISSUE_DEPENDENCY_NOT_FOUND` | `This dependency does not exist` | | `remove` when the pair isn't a row (style precedent: `409 ISSUE_NOT_LINKED` — both issues resolve, so `404` would be wrong) |

Order of checks on `add`: project/issue resolve (`404`) → `blockingIssueId` resolves to the
caller's own issue (`404`) → self-reference (`422`) → duplicate (`409`). `remove`: project/issue
resolve (`404`) → `blockingIssueId` resolves (`404`) → row exists (`409` if not).

No new rate-limit code: dependency writes count against the existing `ISSUE_EDIT_RATE_LIMITED`
bucket (weight 1 per call), the same bucket issue edits and bulk state already share.

## Required tests

- Route access matrix: the new routes join `issues-routes.access-matrix.e2e-spec.ts`
  unchanged (401 without a session, `OriginGuard`, `X-Skip-Cache`, `user-scoped`, foreign/deleted
  project and issue answer `404`, malformed uuids answer `400`).
- Every error code above, in the stated check order, including the two `404` cases sharing one
  message.
- `add`/`remove` response shape, including `syncState` for every combination of link states on
  both sides (both unlinked, one linked, both linked and pushed, both linked and failed).
- `blockedByCount`/`blockingCount` on `show.json` and the list route, including right after an
  `add`/`remove` on the same request cycle.
- No response contains an internal id, a GitHub id, `user_id` or credential material
  ([Exposed identifiers](../../backend/routes/issues.md#exposed-identifiers)).

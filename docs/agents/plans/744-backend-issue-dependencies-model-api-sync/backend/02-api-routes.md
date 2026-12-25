# API routes

Add the four new routes as a dedicated `issue-dependencies.controller.ts`/`IssueDependenciesService`
pair, sibling to `issue-links.controller.ts`/`IssueLinksService`, following every "Every route"
rule the module's existing controllers already follow (`JwtGuard`, `OriginGuard`, class-level
`@CachePolicy(CacheClass.UserScoped)`, `X-Skip-Cache`/`no-store`, `uuidParamPipe()` on path ids,
thin controller — one service call per handler, no branching or querying in the controller).

Relies on: [api.md](../../../specs/issue-dependencies/api.md)

- `backend/src/issues/issue-dependencies.controller.ts`:
  - `POST projects/:projectId/issues/:issueId/blocked-by.json` — list.
  - `POST projects/:projectId/issues/:issueId/blocked-by/add.json` — body `{ blockingIssueId }`
    (DTO `backend/src/issues/dto/blocked-by-add.dto.ts`).
  - `POST projects/:projectId/issues/:issueId/blocked-by/remove.json` — body `{ blockingIssueId }`
    (DTO `backend/src/issues/dto/blocked-by-remove.dto.ts`).
  - `POST projects/:projectId/issues/:issueId/blocking.json` — list, read-only.
  - `:issueId` is the **blocked** issue in every route. `blockingIssueId` is the other issue's
    public uuid (never an internal or GitHub id), and may belong to a different project of the
    same caller.
- `backend/src/issues/issue-dependencies.service.ts` — one method per route, built on Step 1's
  entity/cascade/check logic:
  - `blocked-by.json`/`blocking.json` return an array of `{ issue: { id, title, state, projectId
    }, createdAt, syncState, syncFailedReason }`. `syncState` is derived, never stored: `local`
    (one or both sides unlinked), `pending` (both linked, `synced_at IS NULL`, no failure),
    `synced` (`synced_at` set), `failed` (`sync_failed_reason` set); `syncFailedReason` is `null`
    unless `failed`.
  - `add`/`remove` both return the full refreshed `blocked-by.json` shape plus `blockedByCount`.
  - Check order on `add`: project/issue resolve (404) → `blockingIssueId` resolves to the caller's
    own issue (404) → self-reference (422) → duplicate (409). `remove`: project/issue resolve
    (404) → `blockingIssueId` resolves (404) → row exists (409 if not).
- `backend/src/issues/issue-dependency-http-errors.ts` — new file, one factory function per code,
  same pattern as `issue-link-http-errors.ts`:
  - `422 ISSUE_SELF_DEPENDENCY` — "An issue cannot be blocked by itself" (no `meta`).
  - `409 ISSUE_DEPENDENCY_ALREADY_EXISTS` — "This dependency already exists" (`meta: { issueId,
    blockingIssueId }`).
  - `409 ISSUE_DEPENDENCY_NOT_FOUND` — "This dependency does not exist" (no `meta`).
  - Add the three codes to `backend/src/core/error-codes.ts`'s `ErrorCodes` map, alongside the
    existing `ISSUE_*`/`GITHUB_ISSUE_*` entries.
  - The two `404 NOT_FOUND` cases (missing `:issueId`, or a foreign `blockingIssueId`) reuse the
    existing `NOT_FOUND` factory/message — a foreign id must read exactly like a missing one.
- Rate limiting: dependency writes count against the existing `ISSUE_EDIT_RATE_LIMITED` bucket
  (weight 1 per call) — no new rate-limit code.

## Files to Change

- `backend/src/issues/issue-dependencies.controller.ts` — new controller.
- `backend/src/issues/issue-dependencies.service.ts` — new service.
- `backend/src/issues/dto/blocked-by-add.dto.ts`, `backend/src/issues/dto/blocked-by-remove.dto.ts`
  — new DTOs (`class-validator`-annotated, plus a `toXInput()` mapper, following
  `attach-issue.dto.ts`'s shape).
- `backend/src/issues/issue-dependency-http-errors.ts` — new error catalogue file.
- `backend/src/core/error-codes.ts` — add the three new codes.
- `backend/src/issues/issues.module.ts` (or wherever the module wires up controllers/services) —
  register the new controller/service.
- `backend/src/issues/issues-routes.access-matrix.e2e-spec.ts` (exact filename to confirm at
  implementation time) — add the four new routes to the existing access matrix.

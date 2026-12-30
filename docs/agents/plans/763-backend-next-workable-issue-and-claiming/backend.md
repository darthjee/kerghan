# Backend Plan: Backend: next workable issue and claiming

Main plan: [plan.md](plan.md)

## Overview

Claims are stored in `issues_claims`, deleted wherever an issue closes or goes away, and read by the
next route. The dependencies of this issue (labels, sub-issues, bulk import, blocked-by) are merged.

## Context

Spec: [Spec: Next workable issue](docs/agents/specs/next-workable-issue/specs.md)
Spec revision: `sha256:afb4d8df3e8d30575a221522e88bd7d38b104e5c01398d96a70a298277b9ab9c`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Claim storage, lifecycle and issue responses

Relies on: [next-issue.md](../../specs/next-workable-issue/next-issue.md) "Claims".

- Migration `20261230120037-issues-create-issues-claims.ts` (pattern: the `20261227120036`
  migration): `uuid char(36)`, `issue_id int`, `expires_at`, `created_at`; unique
  `idx_issues_claims_uuid` and `idx_issues_claims_issue_id`. Entity `issue-claim.entity.ts`.
- `issues/issue-claim-store.ts` (pattern: `issue-label-store.ts`): batched active lookup, replace,
  extend, delete per issue, project and user. Times from `Clock`; never `NOW()`.
- Delete on close inside `issue-store.ts` (`update` with `state: 'closed'`, `updateStateMany`), which
  covers edit, bulk close, sync pull and attach. Label-only edits keep the claim.
- Cascades: `issues.service.ts#delete`, `project-links.ts#purge`, `issues-events.listener.ts`.
- `claim: { expiresAt } | null` on every issue object and listing row (`issue-response.ts`,
  `issue-presenter.ts`, one batched load). Never the claim id.
- Keep files under the 300-line limit.

### Step 2 — Next, release and renewal routes

Relies on: [next-issue.md](../../specs/next-workable-issue/next-issue.md),
[`epic` filter](../../specs/next-workable-issue/sub-issues.md#epic-filter),
[label input rules](../../specs/next-workable-issue/labels.md#limits-and-errors).

- Error codes `ISSUE_NOT_CLAIMED`, `ISSUE_CLAIM_MISMATCH`, `ISSUE_NEXT_RATE_LIMITED`;
  `KERGHAN_ISSUES_NEXT_MAX_PER_WINDOW` (60) and `KERGHAN_ISSUES_NEXT_WINDOW_MS` (60000) in
  `issues-config.ts`; `issue-next-rate-limiter.ts` on `FixedWindowRateLimiter`. Release and renew use
  `IssueEditRateLimiter` with weight 1.
- DTOs `next-issue`, `release-claim`, `renew-claim`. Export the repository full-name format through
  `repositories.public`; reuse `label-names.ts` with a maximum of 20.
- `epic` walk in `IssueSubIssueStore`: every descendant, with a seen set, root excluded.
- `issue-next-query.ts` (filters, counts, ordering) and `issue-next.service.ts`: rate limit, resolve
  repository and project, one `READ COMMITTED` transaction locking the project; with `claim`, lock the
  candidate issue, re-check it is workable, then insert. Without `claim`, no issue lock.
- `issue-claims.service.ts` (release, renew): live project, issue `FOR UPDATE`, active claim. No
  marker and no `updated_at` change.
- Controllers `issue-next.controller.ts` and `issue-claims.controller.ts`, user-scoped cache policy,
  `@HttpCode(200)`; register in `issues.module.ts`.
- Register in the test tables: `registered-routes.ts`, the access matrix, `cache-policy.coverage`,
  the content canary, `issues.no-github.spec.ts`, column allowlist and migration specs.
- Tests: the "Required tests" of next-issue.md, the `epic` nested-descendants test, claim deletion on
  all four close paths, cascades, and a race spec (concurrent claims, claim against edit and bulk
  close).

## Files to Change

- `backend/src/database/migrations/20261230120037-issues-create-issues-claims.ts` — new table.
- `backend/src/issues/` — entity, store, query, services, controllers, DTOs, limiter, errors,
  presenter, response, config, module and specs.
- `backend/src/core/error-codes.ts` — three codes.
- `backend/src/repositories/` — export the full-name format.
- `docs/agents/environment-variables/backend.md` — the two new variables (architect).

## CI Checks

- `backend`: `docker-compose run --rm kerghan_tests yarn coverage` (CI job: `backend_tests`)
- `backend`: `docker-compose run --rm kerghan_tests yarn lint` (CI job: `backend_checks`)
- `backend`: `docker-compose run --rm kerghan_db_tests` (CI job: `backend_db_tests`)

## Notes

- The spec lists edit, bulk close and sync pull as close paths; attach can also close an issue and is
  covered by the "every path" rule. The fold (#752) should name it.
- Any link row counts as "linked" for ordering, `gone` links included.
- Unknown repository and repository with no project answer the same `404`.
- No new success logs; ids and outcome only where logging is needed.
- Permanent docs are folded by #752. No proxy, Navi, frontend or infra change.

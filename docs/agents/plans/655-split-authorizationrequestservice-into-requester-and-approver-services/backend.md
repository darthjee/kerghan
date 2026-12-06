# Backend Plan: Split AuthorizationRequestService into requester and approver services

Main plan: [plan.md](plan.md)

## Overview
`backend/src/auth/authorization-request.service.ts` sits at the 300-line `max-lines` limit. Its methods already split cleanly by actor:

- **Requester** (stays in `AuthorizationRequestService`): `create`, `poll`, and the private helpers `#expire`, `#claim`, `#issueSessionFor`, `#ttlMs`, plus `DEFAULT_AUTHORIZATION_REQUEST_TTL_MS`.
- **Approver** (moves to new `AuthorizationRequestApprovalService`): `listOpenForUser`, `authorize`, `deny`, and the private helpers `#loadOwnedOpenRequest`, `#approverPasswordValid`, plus `AUTHORIZE_FAILURE_MESSAGE` / `DENY_FAILURE_MESSAGE`.

No helper is used by both sides, so no new shared collaborator is needed. `guardedTransition` (`authorization-request-transition.ts`) and the result types (`authorization-request-result.ts`) stay shared as they are.

## Context
Part of Epic #653 (reduce oversized backend files). The product decisions made during refinement:
- The requester side keeps the existing class name and file. The approver side is `AuthorizationRequestApprovalService` in `backend/src/auth/authorization-request-approval.service.ts`.
- Approver unit specs are renamed to the new service. The test-support file is split: shared pieces stay in one place, and each service gets its own context builder.
- Code comments pointing at moved methods are updated. The migration file `20260909120009-auth-add-authorize-lockout-columns.ts` is left unchanged (migrations are immutable history).

## Steps

- [01 — Extract AuthorizationRequestApprovalService](backend/01-extract-approval-service.md)
- [02 — Split the unit specs and test support](backend/02-split-specs-and-test-support.md)
- [03 — Update code comments and docs](backend/03-update-comments-and-docs.md)

## CI Checks
- `backend`: `docker-compose run --rm kerghan_tests yarn lint` (CI job: `test`)
- `backend`: `docker-compose run --rm kerghan_tests yarn coverage` (unit + e2e specs, coverage must not drop; CI jobs: `test`, `coverage-final`)
- `backend`: `docker-compose run --rm kerghan_db_tests yarn test:db` (CI job: `backend_db_tests`)

## Notes
- **No behavior change.** Method bodies move verbatim. Response shapes, status codes, uniform failure messages, the lockout and abuse-guard calls, the `compareOrDummy` timing-safe compare, and emitted events stay identical.
- The e2e specs (`authorization-request.controller.*.e2e-spec.ts`) build the real `AuthModule`, so they must pass **unchanged**. That is the main proof of no behavior change.
- Neither service is exported from `AuthModule`. Both stay internal collaborators.
- Each resulting service file should be well under 300 lines (target ≤ 200). The requester side is about 190 lines after the move, the approver side about 140.
- After implementation, the `security` and `data-access` reviewers must look at the change, since it touches the auth flow.

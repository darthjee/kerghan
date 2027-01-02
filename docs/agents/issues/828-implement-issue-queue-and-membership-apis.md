**Spec hub:** [docs/agents/specs/issue-queues/specs.md](docs/agents/specs/issue-queues/specs.md)

## Context

Users need authenticated API operations to create and manage private queues and their manually ordered issue memberships. This issue implements the queue and membership routes on the persistence foundation, following the Issues module's existing access, validation, cache, and rate-limit patterns.

## What to do

Implement the routes and contracts in the spec's [API](docs/agents/specs/issue-queues/api.md) and [security](docs/agents/specs/issue-queues/security.md) parts:

- Queue list/create/show/rename/delete and entry list/all-ids/add/remove/reorder routes, DTOs, services, response shapes, pagination, and standard errors.
- Enforce queue ownership and live-project issue access with non-disclosing `404`s; apply origin/auth guards, user-scoped no-store caching, UUID validation, and the existing per-user issue-edit rate limit to each write.
- Enforce trimmed 1–100-code-point names, case/accent-insensitive unique names, 100 queues/user and 5,000 entries/queue, duplicate add behavior, append/remove/reorder semantics, atomic complete-membership reorder and stale conflict behavior.
- Raise the reorder route JSON body limit to 256 KB only for that route.
- Add route access-matrix, service, e2e and DB-backed tests for success, validation, access isolation/non-disclosure, limits, pagination/query bounds, concurrency, no-op rename/order, all-or-nothing reorder (including 5,000 ids), rate limiting, and refusal-without-write behavior.

The persistence and lifecycle foundation is delivered separately; do not implement `POST /issues/next.json` queue selection or frontend UI here.

## Acceptance criteria

- Every route, request/response shape, error code/message, check ordering, and rate-limit rule in `api.md` is implemented.
- Queue contents are always scoped to the owning user and their live projects; foreign identifiers are not disclosed.
- Membership order stays dense and stable; stale/partial/foreign reorder requests make no changes.
- Responses expose public UUIDs only and never internal ids or `user_id`.
- Required route access, API behavior, database concurrency, and security tests pass; relevant backend lint and coverage pass.

## Dependencies

- Depends on #827 for queue persistence, access integration, cleanup, and transaction/locking primitives.
- Queue-based selection and the UI can build on these contracts independently once their needed API/model work is available.

## Responsible agent

Backend, with data-access and security review.

## Spec sections

- `api.md`: routes, objects, pagination, writes, errors, rate limits, check order, required tests.
- `security.md`: ownership, non-disclosure, cache, content/logging, review checks.
- `data-model.md`: queue limits, dense ordering, serialization and locks.

# Backend Plan: Add persistence and lifecycle support for issue queues

Main plan: [plan.md](plan.md)

## Context
Persistence foundation for issue queues in the `issues` module (`backend/src/issues`).

Spec: [Issue queues](docs/agents/specs/issue-queues/specs.md)
Spec revision: `sha256:cb92b1937df06542b7620b23fba59032348feb0e0dc25ced46d6617ca35c41ee`
The spec wins on technical detail; the issue on scope.

## Steps

- [01 — Migration and entities](backend/01-migration-and-entities.md)
- [02 — Access lookup and queue primitives](backend/02-access-and-primitives.md)
- [03 — Deletion cleanup](backend/03-deletion-cleanup.md)

## CI Checks
- `backend`: `docker-compose run kerghan_tests yarn coverage` (CI job: `backend_tests`), including the DB-backed tier
- `backend`: `docker-compose run kerghan_tests yarn lint` (CI job: `backend_checks`)

## Notes
- No API route, no frontend, no `next.json` change.
- No new environment variable; limits are fixed constants.

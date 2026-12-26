# Backend Plan: Backend: cross-project issue title search (dependency picker)

Main plan: [plan.md](plan.md)

## Overview
A new read route in the Issues module, with its own thin controller, DTO, service method and single joined query.

## Context
Needed by the dependency picker of #745. Response: `{ issues: [{ id, title, state, projectId, projectName }],
pagination: { page, perPage, total, totalPages } }`.
Spec: [Issue dependencies ("blocked by")](docs/agents/specs/issue-dependencies/specs.md)
Spec revision: `sha256:ae57a6724cb9a5f585bc78f7dfd3aee3f9a2bee9f16ca0acbb6e0df2dee6cd2f`
The spec wins on technical detail; the issue on scope.

## Steps

- [01 — Query, service and route](backend/01-route.md)
- [02 — Tests](backend/02-tests.md)
- [03 — Docs and spec](backend/03-docs.md)

## CI Checks
- `backend`: `docker-compose run --rm kerghan_tests yarn coverage`
- `backend`: `docker-compose run --rm kerghan_db_tests yarn test:db` (CI job: `backend_db_tests`)
- `backend`: `docker-compose run --rm kerghan_tests yarn lint` (CI job: `backend_checks`)

## Notes
- No proxy change: Tent forwards every `.json` request and skips the cache on `X-Skip-Cache`. No migration.
- `projectName` is a new exposed field; it is the caller's own project name.

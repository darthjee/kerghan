# Backend Plan: Backend: parent and sub-issues (model, API, GitHub sync)

Main plan: [plan.md](plan.md)

## Overview

Build the relationship the way issue dependencies (#739) were built: a separate table and store, a thin controller, a presenter, and a sync step that receives bound GitHub calls from `IssuesSyncService` (the only injector of the writer).

## Context

The `epic` filter, bulk import, frontend and module-doc folding are out of scope. The issue's "Implementation decisions" section settles the behaviour the spec leaves open; follow it.

Spec: [Spec: Next workable issue](docs/agents/specs/next-workable-issue/specs.md)
Spec revision: `sha256:afb4d8df3e8d30575a221522e88bd7d38b104e5c01398d96a70a298277b9ab9c`
The spec wins on technical detail; the issue on scope.

## Steps

- [01 — Data model and lifecycle](backend/01-data-model-and-lifecycle.md)
- [02 — Routes and response fields](backend/02-routes-and-responses.md)
- [03 — GitHub operations](backend/03-github-operations.md)
- [04 — Sync](backend/04-sync.md)

## CI Checks

- `backend`: `docker-compose run --rm kerghan_tests yarn coverage` (CI job: `backend_tests`)
- `backend`: `docker-compose run --rm kerghan_tests yarn lint` (CI job: `backend_checks`)
- `backend`: `docker-compose run --rm kerghan_db_tests yarn test:db` (CI job: `backend_db_tests`)

## Notes

- No Navi change: the new routes are `POST`, user-scoped and never warmed.
- No new GitHub App permission is expected; the opt-in live contract spec is what confirms it, including the "no parent" `404`.
- Follow the module's file-size convention: put parent sync in its own files, not in `issues-sync.service.ts` (270 lines already).
- Data-access and security reviews apply (new endpoints, new response fields, new outbound writes).

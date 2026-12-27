# Backend Plan: Backend: bulk import of open GitHub issues

Main plan: [plan.md](plan.md)

## Context
Implements [import.md](../../specs/next-workable-issue/import.md). The issue's "Decisions filling gaps in the hub" section adds the detail the spec leaves open; follow both.

Spec: [Next workable issue](docs/agents/specs/next-workable-issue/specs.md)
Spec revision: `sha256:afb4d8df3e8d30575a221522e88bd7d38b104e5c01398d96a70a298277b9ab9c`
The spec wins on technical detail; the issue on scope.

## Steps

- [01 — Listing operation](backend/01-listing-operation.md)
- [02 — Tables, stores and skips](backend/02-tables-stores-skips.md)
- [03 — Import job and page writer](backend/03-import-job.md)
- [04 — Routes and project refresh](backend/04-routes-and-refresh.md)
- [05 — Docs](backend/05-docs.md)

## CI Checks
Run through `docker-compose` only; take the exact scripts from `backend/package.json` and `.circleci/config.yml`.
- `backend/`: `docker-compose run --rm kerghan_tests yarn test`
- `backend/`: `docker-compose run --rm kerghan_tests yarn lint`
- `backend/`: the DB tier (CI job `backend_db_tests`), for the `*.db-spec.ts` files.

## Notes
- Files are capped at 300 lines and complexity 10: keep the job thin and split the service (guards, listing walk, page writer).
- Bulk-created issues are new, so they have no local relationships to backfill (`IssueLinkRelations.backfill` is not needed).
- Issues unlinked before this release have no skip record and can be imported again. This is accepted.
- The 50 MiB listing cap is a worst-case bound per busy worker, accepted.
- The endpoints change: the `cache`, `security` and `data-access` agents review the result.

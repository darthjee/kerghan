# Backend Plan: Add queue-based next issue selection and claims

Main plan: [plan.md](plan.md)

## Overview
Extend the existing next-issue DTO, query and service with a queue scope. Filtering, the blocked/claimed rules, counts, claim writing, the rate limit and the response shape are reused.

## Context

Spec: [Issue queues](docs/agents/specs/issue-queues/specs.md)
Spec revision: `sha256:cb92b1937df06542b7620b23fba59032348feb0e0dc25ced46d6617ca35c41ee`
The spec wins on technical detail; the issue on scope.

- #827 and #828 already provide the queue tables, `IssuesAccess.findOwnQueue` (`404 Queue not found`), `IssuesAccess.lockLiveProjects`, the queue cleanup in deletions and the test seeds (`queue-seeds.ts`).
- `IssueNextService` locks the project, selects, locks the issue, rechecks and writes the claim. `IssueNextQuery` is scoped to one `projectId`.

## Steps

1. [Request validation](backend/01-request-validation.md)
2. [Queue candidate query](backend/02-queue-candidate-query.md)
3. [Selection and claims](backend/03-selection-and-claims.md)
4. [DB-backed, race and security tests](backend/04-db-and-security-tests.md)

## CI Checks
From `.circleci/config.yml`:

- `backend_tests`: `docker-compose run --rm kerghan_tests yarn coverage`
- `backend_checks`: `docker-compose run --rm kerghan_tests yarn lint` (after `yarn lint_fix`)
- `backend_db_tests`: `docker-compose run --rm kerghan_db_tests yarn test:db` (or `make db-tests`)
- `docker-compose run --rm kerghan_tests yarn build` as a type check (the swc Jest transform does not type check)

## Notes

- No migration, new provider, env var, route or Navi change. The route docs and module docs are rewritten by the spec fold (#818), not here.
- `lockLiveProjects` asks for `ORDER BY id`, but InnoDB locks rows in the order of the index it scans (probably a `user_id` prefixed unique index), then sorts. Two callers share the plan and single-project lockers hold only one project, so no cycle is expected. Confirm with `EXPLAIN` and raise it in the data-access review; forcing the order is a change to a shared primitive.
- Restricting queue claim candidates to the locked project ids (step 3) is an addition to the spec's wording. It closes the window where a project created after the locks is selected without its project lock.
- Check `EXPLAIN` of the queue selection: it should read the entries through (`queue_id`, `position`) or (`queue_id`, `issue_id`) and issues by primary key.
- Reviews: `data-access` (locks, query plan) and `security` (ownership, non-disclosure, logging).

# backend Plan: Implement issue queue and membership APIs

Main plan: [plan.md](plan.md)

## Context

Spec: [Issue queues](docs/agents/specs/issue-queues/specs.md)
Spec revision: `sha256:cb92b1937df06542b7620b23fba59032348feb0e0dc25ced46d6617ca35c41ee`
The spec wins on technical detail; the issue on scope.

#827 already provides the tables, entities, `IssueQueueWriter` (create, rename, delete, add,
remove, reorder, returning outcomes), the stores, limits, cleanup, `queueNotFound` and
`IssuesAccess.findOwnQueue`. What is missing is the read side, the HTTP layer (DTOs, services,
controllers, error codes, rate limit, the reorder body limit) and the tests. No migration.

## Steps

1. [Queue reads and response shapes](backend/01-queue-reads.md)
2. [DTOs, services, controllers and errors](backend/02-routes.md)
3. [Reorder body limit](backend/03-reorder-body-limit.md)
4. [HTTP-layer tests](backend/04-http-tests.md)
5. [DB-backed tests](backend/05-db-tests.md)

## CI Checks

| Local command | CircleCI job |
| --- | --- |
| `docker-compose run --rm kerghan_tests yarn coverage` | `backend_tests` |
| `docker-compose run --rm kerghan_db_tests yarn test:db` | `backend_db_tests` |
| `docker-compose run --rm kerghan_tests yarn lint` (`lint_fix` while working) | `backend_checks` |
| `docker-compose run --rm kerghan_tests yarn build` | none (local check) |

## Notes

- Out of scope: `next.json` queue selection (and its parts of the security tests) and any frontend.
- The spec fold into `docs/agents/` is not part of this plan; the spec stays `Implementing`.
- `security` and `data-access` review the result.
- The writer's `no_user` creation outcome (account deleted mid-request) has no status in the spec;
  the plan answers `404`, as project creation does.
- An added issue deleted between the commit and the response read answers `404 Issue not found`.

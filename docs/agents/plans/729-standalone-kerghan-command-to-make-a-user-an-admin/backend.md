# Backend Plan: Standalone: kerghan command to make a user an admin

Main plan: [plan.md](plan.md)

## Shared contracts

The backend produces the script path, argument handling, output lines and exit codes of [Shared contracts](plan.md#shared-contracts). Implement them exactly: the client depends on them.

## Steps

- [01 — Add the promotion service](backend/01-add-promotion-service.md)
- [02 — Add the CLI and its minimal module](backend/02-add-cli-and-minimal-module.md)
- [03 — Update the Auth docs](backend/03-update-auth-docs.md)

## CI Checks

- `backend`: `docker-compose run --rm kerghan_tests yarn test` and `docker-compose run --rm kerghan_tests yarn lint` (CI jobs: `test`, `yarn_project`)
- `backend` (DB tier): `make db-tests` (CI job: `backend_db_tests`)

## Notes

- `AppModule` must not be booted: its hooks start the worker engine, enqueue pending issue syncs (GitHub writes) and synchronize the default user, next to the live server.
- Do not change `integrations-keys`: #732 tracks the same problem there.
- No HTTP route, migration, event or environment variable is added.

# Backend Plan: Split issues-http-errors.ts by domain (project / issue / link errors)

Main plan: [plan.md](plan.md)

## Overview
This is a pure refactor of the Issues module's HTTP error helpers into three files, one per domain. Every exception class, status, code, message and body stays byte-identical. No re-export is kept, and the old file and its spec are deleted.

## Context
`backend/src/issues/issues-http-errors.ts` is exactly 300 lines, the backend ESLint `max-lines` limit. Its only importers are inside `backend/src/issues/`: 11 source files and 5 specs. The issue fixes the file boundaries. Each error goes in the file for what it is *about*, not the file of the code that raises it. Part of Epic #653.

## Steps

- [01 — Create the three domain error files](backend/01-create-domain-error-files.md)
- [02 — Repoint importers and delete the old file](backend/02-repoint-importers.md)
- [03 — Split the unit spec](backend/03-split-unit-spec.md)
- [04 — Update the docs that name the old file](backend/04-update-docs.md)

## CI Checks
- `backend`: `docker-compose run --rm kerghan_tests yarn lint` (lint)
- `backend`: `docker-compose run --rm kerghan_tests yarn test` (unit + e2e; check `package.json` for the exact e2e script)
- `backend`: `docker-compose run --rm kerghan_db_tests` (`make db-tests`)

## Notes
- Move the code verbatim: keep every comment and JSDoc, and keep the declaration order within each file. That includes the comment on `REPOSITORY_NOT_FOUND_MESSAGE` about the ESLint boundary and the intentional duplicate of the Repositories message.
- Some importers need more than one new file. `issue-link-writer.ts` and `issue-links.service.ts` both use `issuesLimitReached` (issue errors) together with link and project errors. Split those import lists accordingly.
- The new files may import from each other only if strictly needed. They should not need to, because the two types belong only to the link file.
- Run every command through `docker-compose`, never on the host.

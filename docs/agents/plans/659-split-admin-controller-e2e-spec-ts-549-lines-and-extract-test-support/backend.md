# Backend Plan: Split admin.controller.e2e-spec.ts (549 lines) and extract test support

Main plan: [plan.md](plan.md)

## Overview
Split the AdminController e2e spec by endpoint group, following the `<subject>.<concern>.e2e-spec.ts` naming already used by `auth.controller.<area>.e2e-spec.ts` and `admin.controller.default-user.e2e-spec.ts`. The inline admin-caller setup moves to a new module-local helper. Production code is not touched.

## Context
The current spec has three top-level blocks inside `describe('AdminController (e2e)')`, all sharing `const ctx = useTestApp({ adminGuard: true, registerDefaultUser: false })`:

- `when the caller is unauthenticated` (lines 16-39): 401 for search, recovery-link, send-recovery-email, edit, plus `it.each(['approve.json', 'deny.json'])`.
- `when the caller is authenticated but not an admin` (lines 41-92): 403 for the same routes. It uses the inline `registerAndLogin(username, email)` helper (lines 10-14), and the approve/deny `it.each` checks that nothing changes.
- `when the caller is an admin` (lines 94-548): a `beforeEach` registers `darthjee` (target, `targetUserId`) and `obi-wan` (flagged `isAdmin = true`, logged in as `adminCookie`), and defines `post(path, body = {})`, which sends with the admin cookie. Its sub-blocks are search (112-223), approve (225-282), deny (284-358), other admin routes on a denied user (360-377), recovery-link (379-407), send-recovery-email (409-435) and edit, including `githubHandle` (437-548).

Existing helpers to reuse: `useTestApp`, `registerUser` and `loginCookie` from `auth.controller.e2e-test-support.ts`, and `expectErrorBody` from `support/error-body.ts`. Before starting, check `support/` on an up-to-date `main` for anything that sibling #653 sub-issues have added.

## Steps

- [01 — Extract the admin e2e support helper](backend/01-extract-admin-e2e-support.md)
- [02 — Split the access and search specs](backend/02-split-access-and-search.md)
- [03 — Split the approve/deny spec](backend/03-split-approve-deny.md)
- [04 — Split the recovery and edit specs and remove the original](backend/04-split-recovery-edit-remove-original.md)
- [05 — Verify test count, assertions, coverage and docs](backend/05-verify.md)

## CI Checks
- `backend`: `docker-compose run --rm kerghan_tests yarn lint` (lint, including `max-lines`)
- `backend`: `docker-compose run --rm kerghan_tests yarn coverage` (CI job: `backend_tests`, which runs the unit and e2e specs)
- `backend`: `docker-compose run --rm kerghan_db_tests` (`make db-tests`; db specs, unaffected but must still pass)

## Notes
- Never run `yarn`/`node` on the host. Always use `docker-compose`.
- Keep the `ctx = useTestApp(...)` call at the top-level `describe` of each new file. Jest hooks registered by `useTestApp` must stay per file.
- The total test count (each `it.each` row counts) must match the baseline from step 01. Moving a case into a shared behavior is allowed only if two cases were exact duplicates, and the PR must call that out.

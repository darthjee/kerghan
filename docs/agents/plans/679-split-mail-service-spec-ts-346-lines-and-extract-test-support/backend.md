# Backend Plan: Split mail.service.spec.ts (346 lines) and extract test support

Main plan: [plan.md](plan.md)

## Overview
`backend/src/mail/tests/mail.service.spec.ts` has 346 lines, above the 300-line goal of Epic #653. Split it into three specs, by concern, and move the shared fixtures and harness into a module-local support file. Production code is not touched.

## Context
The current spec has four parts:

- **Fixtures** (lines 5–68): `enabledConfig`, `disabledConfig`, `validParams`, `templates`, `templateParams`, `entryPoints` (the `EntryPoint[]` table that drives `describe.each`).
- **Harness** (lines 71–89): `deliver`, `methods` and `logger` mocks that are recreated in `beforeEach`, `jest.restoreAllMocks()` in `afterEach`, and `makeService(config, methodsArg = methods, templatesArg = templates)`.
- **Shared behaviors** (`describe.each(entryPoints)`, lines 92–201): enabled success, disabled skip, unknown method and delivery-failure log redaction, run against both `sendEmail` and `sendEmailTemplate`.
- **Per-method scenarios**: `sendEmail` (lines 203–280) and `sendEmailTemplate` (lines 282–345).

Before starting, check `backend/src/mail/tests/support/`. It does not exist yet, but a sibling #653 sub-issue may have added helpers on `main`.

## Steps

- [01 — Extract the mail service harness](backend/01-extract-mail-service-harness.md)
- [02 — Split the shared entry-point behaviors](backend/02-split-entry-points-spec.md)
- [03 — Split the sendEmail and sendEmailTemplate specs](backend/03-split-per-method-specs.md)
- [04 — Verify counts, coverage and docs](backend/04-verify-and-document.md)

## CI Checks
- `backend`: `docker-compose run --rm kerghan_tests yarn lint` (CI job: backend lint step)
- `backend`: `docker-compose run --rm kerghan_tests yarn coverage` (CI job: `backend_tests`)
- `backend`: `docker-compose run --rm kerghan_db_tests` (CI job: `backend_db_tests`). It should be unaffected, but run it as the issue requires. The e2e specs run within the default jest suite.

## Notes
- ESLint turns `max-lines` off for spec/test-support files, so the 300-line limit is not enforced by lint. Check it with `wc -l`.
- The harness must not share mutable mocks across files at module scope. Each spec file registers its own `beforeEach`/`afterEach` through the harness (for example a `useMailServiceHarness()` that returns a getter object), so test isolation stays the same.
- Keep the `describe('MailService', ...)` top-level name in each file, so test names stay recognizable.

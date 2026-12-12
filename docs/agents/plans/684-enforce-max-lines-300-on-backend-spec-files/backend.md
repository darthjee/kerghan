# Backend Plan: Enforce max-lines 300 on backend spec files

Main plan: [plan.md](plan.md)

## Overview

Bring backend spec files (`*.spec.ts`, `*.e2e-spec.ts`, `*.db-spec.ts`) under the existing 300-line `max-lines` warning by deleting the spec-only override, and document that the limit applies to specs too.

## Context

- `backend/eslint.config.mjs`, last config entry: `files: ['**/*.spec.ts', '**/*.e2e-spec.ts', '**/*.db-spec.ts']` sets the jest `globals` and also `rules: { 'max-lines': 'off' }` with the comment "Test doubles/fixtures legitimately grow past the source file limit."
- The TypeScript source entries already set `'max-lines': ['warn', { max: 300 }]` (default counting: blank and comment lines included).
- **Prerequisite**: #682 and #683 must have merged first. They split the last two specs over 300 lines (`backend/src/core/tests/http-exception.filter.spec.ts`, 319 lines, and `backend/src/integrations/tests/integrations.service.test-connection.spec.ts`, 305 lines).
- Backend lint is `eslint src` (no `--max-warnings 0`), so the rule stays advisory. Making warnings fail CI is out of scope.
- The frontend already applies the limit to specs. No frontend change.

## Steps

- [01 — Check for remaining oversized specs](backend/01-check-oversized-specs.md)
- [02 — Remove the spec max-lines override](backend/02-remove-spec-override.md)
- [03 — Document the limit for specs](backend/03-document-limit.md)

## CI Checks

- `backend`: `docker-compose run --rm kerghan_tests yarn lint` (CI job: `backend_checks`)
- `backend`: `docker-compose run --rm kerghan_tests yarn test` (CI job: `backend_tests`), unchanged but run as a regression check

## Notes

- Do not change the rule's level (`warn`) or its options. Specs must be measured exactly like source files.
- Never run `yarn`/`eslint` on the host; always go through docker-compose.
- `docs/agents` never cites issue or PR numbers.

# Backend Plan: Backend: issue labels (storage, editing API, GitHub sync)

Main plan: [plan.md](plan.md)

## Overview
Deliver `labels.md` in one PR, with its required tests written alongside each step.

## Context
Spec: [Spec: Next workable issue](docs/agents/specs/next-workable-issue/specs.md)
Spec revision: `sha256:afb4d8df3e8d30575a221522e88bd7d38b104e5c01398d96a70a298277b9ab9c`
The spec wins on technical detail; the issue on scope.

## Steps

- [01 — Storage and migration](backend/01-storage-and-migration.md)
- [02 — Editing API and responses](backend/02-editing-api-and-responses.md)
- [03 — GitHub reads and writes](backend/03-github-operations.md)
- [04 — Reconcile](backend/04-reconcile.md)
- [05 — Import and attach](backend/05-link-creation.md)

## CI Checks
Run through `docker-compose` (services `kerghan_tests` and `kerghan_db_tests`), never on the host.
- `backend`: `yarn test` (CI job: `backend_tests`)
- `backend`: `yarn test:db` (CI job: `backend_db_tests`)
- `backend`: `yarn lint` (CI job: `backend_checks`)

## Notes
- The "Required tests" of [labels.md](../../specs/next-workable-issue/labels.md#required-tests) are the acceptance bar, including the two-user baseline, the route access matrix and the log canary.
- GitHub behaviour it does not document stays unverified until the contract spec is run live.
- The security and data-access reviewers check the result.

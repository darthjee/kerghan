# Backend Plan: Backend: issue dependencies (model, API, sync)

Issue: [744-backend-issue-dependencies-model-api-sync.md](../../issues/744-backend-issue-dependencies-model-api-sync.md)

## Overview

Adds the `issues_dependencies` table, four new routes (`blocked-by.json`, `blocked-by/add.json`,
`blocked-by/remove.json`, `blocking.json`), and the GitHub sync integration (three new
Integrations-module operations plus an extension of the existing per-link reconcile job) that lets
a Kerghan issue declare it is blocked by another Kerghan issue, kept synced with GitHub for issues
linked on both sides. Purely additive; no existing route or field changes shape, and no action
(close/reopen/delete) is ever refused because of a dependency.

## Context

Spec: [Issue dependencies ("blocked by")](docs/agents/specs/issue-dependencies/specs.md)

Spec revision: `sha256:cc1640f521c4dade3bf518ef0a6d3633126c3d045c66ca4ce403d080660d4de9`

The spec wins on technical detail; the issue on scope.

#745 (frontend, a separate issue) is blocked by this one — it consumes the four routes this plan
adds.

## Steps

- [01 — Data model](backend/01-data-model.md)
- [02 — API routes](backend/02-api-routes.md)
- [03 — GitHub sync integration](backend/03-github-sync.md)

## CI Checks

- `backend`: `yarn coverage` (CI job: `backend_tests`)
- `backend`: `yarn test:db` (CI job: `backend_db_tests`)
- `backend`: `yarn lint` (CI job: `backend_checks`)

## Notes

- Dedicated `issue-dependencies.controller.ts`/`issue-dependencies.service.ts` files, sibling to
  `issue-links.controller.ts`/`IssueLinksService`, rather than growing an existing file — matches
  the module's existing one-concern-per-file split (`issues.*` vs `issue-links.*`).
- No Navi cache-warmer config change: `navi/navi_config.yaml` has the entire Issues resource
  commented out pending the whole module's own warm-up work, unrelated to this issue; the new
  routes inherit the class-level `@CachePolicy(CacheClass.UserScoped)` from whichever controller
  they land in, same as every existing issue route.
- Confirm the next free migration timestamp (suggested: `20261124120032`, right after
  `20261124120031-repositories-add-provider.ts`) immediately before creating the migration file, in
  case another migration has landed in the meantime.
- Confirm `backend/src/core/cache-class.ts`'s `CacheClass` enum member name (`UserScoped` is used
  above per every sibling controller; not re-opened during planning) before writing the controller.
- The dependency contract spec's live-mode env var names (e.g.
  `KERGHAN_GITHUB_CONTRACT_BLOCKING_ISSUE`) are not yet defined anywhere; pick names consistent with
  `github-issue-redirect.contract.spec.ts`'s `KERGHAN_GITHUB_CONTRACT_ISSUE`/`_DELETED_ISSUE`/
  `_TRANSFERRED_ISSUE` pattern when writing Step 3.

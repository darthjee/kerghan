# Plan: Docs: drop issue references from docs/agents/modules and backend

Issue: [651-docs-drop-issue-references-from-docs-agents-modules-and-backend.md](../../issues/651-docs-drop-issue-references-from-docs-agents-modules-and-backend.md)

## Overview

Docs-only change. Rewrite every reference to a past Kerghan issue or PR under `docs/agents/modules/` and `docs/agents/backend/` so each passage states the current behavior, following the issue's rewrite rule. This is the same approach as the merged sibling changes for `docs/agents/standalone` and `docs/agents/architecture`.

## Context

The rule, the exclusions and the scan are defined in the issue file. In short: drop "(#N)" and "added by #N" and keep the fact. "Product decision: #N" / "Amends #N" become links to the defining doc (the spec entry in `docs/agents/specs.md` or the module page). Open work moves to `docs/agents/future.md`. Purely historical lines ("Who added it", "Done in #463", "Owned by #463") are deleted, but any present-tense fact in them is kept. Never drop a fact.

Exclusions: `TODO(#324-migration)` (in `modules/auth/routes.md`, `backend/routes/auth.md`, `backend/routes/auth/login.md`); the `12` / `#12` / `.../issues/12` examples in `backend/routes/issues/github-link.md` and `modules/issues/frontend/linking-and-sync.md`; the upstream Navi references in `modules/workers.md`, rewritten fully qualified as `darthjee/navi#1004`, `darthjee/navi#1005`, `darthjee/navi#1006`; and markdown anchors.

Scan pitfall: `docs/agents/modules/issues/` and `docs/agents/backend/routes/issues/` are doc folders about the Issues module. Only links that resolve into `docs/agents/issues/` or `docs/agents/plans/` (they name a `<NNN>-<slug>.md` file) are hits.

## Steps

- [01 — Issues module and routes](plan/01-issues-module-and-routes.md)
- [02 — Repositories and Integrations](plan/02-repositories-and-integrations.md)
- [03 — Auth, workers, mail and other backend routes](plan/03-auth-workers-mail-backend.md)
- [04 — Final scan and link check](plan/04-final-scan-and-link-check.md)

## Notes

- Scan command (run from the repo root, read-only `grep`, no runtime needed):
  `grep -rnE 'github\.com/[^/ ]+/[^/ ]+/(issues|pull)/[0-9]+|(^|[^A-Za-z0-9/&\]-])#[0-9]+\b|\b([Ii]ssue|[Ee]pic|PR)s? #[0-9]+|(issues|plans)/[0-9]+-[a-z0-9-]+\.md' docs/agents/modules docs/agents/backend`
  The baseline is about 96 matches across about 37 files, including the exclusions above.
- When a decision reference is replaced by a link, find the matching entry in `docs/agents/specs.md` (Issues and Projects, Integrations, Repositories, user approval, default user) and link it. If there is no spec entry, link the module page that defines the rule.
- Where a sentence says a later issue "adds" something (e.g. "#558 adds ..." in `integrations/github-service/issues.md`), check the code to see whether it exists today. If it does, state it as current. If not, describe the gap in `docs/agents/future.md`.
- No CI job lints `docs/agents`; there are no code tests.

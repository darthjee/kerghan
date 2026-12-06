# Plan: Docs: drop issue references from docs/agents/architecture

Issue: [650-docs-drop-issue-references-from-docs-agents-architecture.md](../../issues/650-docs-drop-issue-references-from-docs-agents-architecture.md)

## Overview

Rewrite the 7 files under `docs/agents/architecture/` that cite past issues or PRs, so each passage states how the system works now. This is a docs-only change owned by the architect (`docs/agents/` is the architect's scope), and no specialist agent has work. `docs/agents/architecture.md` has no references today and stays as it is.

## Context

Part of Epic #648. Sibling issues: #649 (standalone, done), #651 (`modules` and `backend`) and #652 (top-level docs, `AGENTS.md`, `CLAUDE.md` and the convention). The issue file holds the rewrite rule and the exclusions; this plan applies them passage by passage. A scan at planning time found 45 hits:

| File | Hits |
|---|---|
| `infra/releases.md` | 14 |
| `frontend.md` | 14 (2 are the `TODO(#324-migration)` marker, which stays) |
| `security.md` | 6 (1 is the `TODO(#324-migration)` marker, which stays) |
| `infra/workflow.md` | 5 |
| `infra/ci-jobs.md` | 3 |
| `proxy.md` | 2 |
| `backend/request-pipeline.md` | 1 |

All the cited issues the rewrites depend on are closed (#560–#563 included), so nothing needs to move to `docs/agents/future.md`.

## Steps

- [01 — frontend.md](plan/01-frontend.md)
- [02 — security.md, proxy.md and request-pipeline.md](plan/02-security-proxy-pipeline.md)
- [03 — infra/releases.md](plan/03-infra-releases.md)
- [04 — infra/workflow.md and infra/ci-jobs.md](plan/04-infra-workflow-ci-jobs.md)
- [05 — Verify](plan/05-verify.md)

## CI Checks

- Image-pin prose check: `scripts/bump_image.sh --check` scans every page under `docs/agents/` (except `issues/`, `plans/`, `external/` and `architecture/security.md`) for image references. The edits in `infra/releases.md` and `infra/ci-jobs.md` touch sentences that name images (`mysql:9.3.0`, `darthjee/kerghan`), so run it locally: `docker-compose run --rm --entrypoint scripts/bump_image.sh scripts_tests --check` (CI job: `scripts_tests`).

## Notes

- Spec ids such as `S3`, `U6` and `U11` in `frontend.md` are references to the spec's rules, not issues. Leave them.
- `TODO(#324-migration)` appears verbatim in the frontend and backend code, so every quoted occurrence stays. The bare `(#324)` in `security.md` does not quote the marker and goes.
- Markdown anchors (`#release-kerghan--the-production-image-on-docker-hub`, `#tent-version`, …) and `moby/buildkit` are not references.
- `CLAUDE.md` also cites #295. That belongs to #652, so leave `CLAUDE.md` alone here.
- Do not fix unrelated stale facts found along the way. Note them in the PR description instead. One example: `frontend.md` says "only the edit form uses the countdown so far", but bulk close and reopen use it too.

# Plan: Docs: drop issue references from top-level docs, AGENTS.md and CLAUDE.md, and add the convention

Issue: [652-docs-drop-issue-references-from-top-level-docs-agents-md-and-claude-md-and-add-the-convention.md](../../issues/652-docs-drop-issue-references-from-top-level-docs-agents-md-and-claude-md-and-add-the-convention.md)

## Overview

Docs-only change, owned by the architect (root files and top-level `docs/agents` pages are cross-cutting). Remove the remaining Kerghan issue references from `CLAUDE.md`, `AGENTS.md` and the top-level `docs/agents` pages, rewriting each passage as current state. Then write the convention that keeps them out, in `docs/agents/contributing.md` with a pointer from `AGENTS.md`. This is the last sub-issue of Epic #648.

## Context

A scan on `main` (after #649–#651 merged) finds the remaining occurrences only in `CLAUDE.md`, `AGENTS.md`, `docs/agents/product.md`, `docs/agents/specs.md`, `docs/agents/future.md` and `docs/agents/summary.md`. The `environment-variables/`, `external/` and `specs/` subfolders are clean. The `Plans` and `Issues` folder links in `index.md` and `summary.md` stay (navigation, not a past issue). `darthjee/navi#1006` in `future.md` stays (external upstream reference).

## Steps

- [01 — Rewrite the boundary wording in CLAUDE.md and AGENTS.md](plan/01-root-boundary-wording.md)
- [02 — Rewrite product.md and drop the specs.md decision column](plan/02-product-and-specs.md)
- [03 — Rewrite future.md and summary.md](plan/03-future-and-summary.md)
- [04 — Add the current-state convention](plan/04-convention.md)
- [05 — Verify with the scan](plan/05-verify.md)

## CI Checks

- No CI job lints Markdown under `docs/`; nothing to run. Any tool used for checks runs through `docker-compose`, never on the host.

## Notes

- Never drop a fact: each removed number's sentence is either rewritten with the same information or deleted for being purely historical.
- `AGENTS.md` changes in steps 01 and 04 need a single bump of its `_Last updated:_` line to the date of the change (done in step 04).
- Leave verbatim literals outside this area alone (for example `TODO(#324-migration)`, the `(#384)` marker string in `standalone/inner-stack.md`).

# Issue: Docs: drop issue references from docs/agents/architecture

## Description

Remove references to past issues and PRs from the architecture docs. Rewrite the affected passages to describe how the system works now. Part of Epic #648.

## Problem

`docs/agents` should describe the **current state** of the system. The architecture pages still cite past issues and PRs: full GitHub URLs, the short forms `#NNN`, `issue #N`, `epic #N` and `PR #N`, and relative links into `docs/agents/issues/` and `docs/agents/plans/`. Those references belong to GitHub and git history. They tell a reader why or when something changed, not how it works.

## Expected Behavior

After this change, a scan of `docs/agents/architecture/` and `docs/agents/architecture.md` finds no issue or PR references except the exclusions listed below. Every passage that used to cite a number states the same fact in present-tense terms, or is deleted because it was only history.

## Solution

### Scope

Everything under `docs/agents/architecture/` and `docs/agents/architecture.md`. A scan at discussion time found 45 occurrences in 7 files:

| File | Occurrences | Notes |
|---|---|---|
| `infra/releases.md` | 14 | Partly a log; delete what is only history (e.g. the "#580's diagnosis … #589" aside). |
| `frontend.md` | 14 | The Issues and Projects section is written in terms of #560–#563 ("built by", "come with", "the slot #561 left empty"). All four are closed, so describe the screens as they are now. Two of the hits are the `TODO(#324-migration)` code marker, which stays. |
| `security.md` | 6 | Includes "#295" as the product decision for GitHub credential storage: link to the integrations entry in `docs/agents/specs.md` instead. One hit is the `TODO(#324-migration)` marker, which stays. |
| `infra/workflow.md` | 5 | "introduced in PR #33 (issue #30)" for `.codacy.yml`: keep the reason (the PMD parser limitation), drop the numbers. "added by #17 when…": keep only the current dependency fact. |
| `infra/ci-jobs.md` | 3 | The MySQL reset (`9.3.0` → `8.4.11`) and the old `darthjee/kerghan` dev tag are still actionable for a developer with old local state. Keep them, described by version or tag rather than by issue. |
| `proxy.md` | 2 | Drop `(#630)` and `(#613)`, keep the facts. |
| `backend/request-pipeline.md` | 1 | Drop `(#613)`, keep the fact. |

Re-run the scan at implementation time; the table is a starting point, not the full list.

### Rewrite rule

Rewrite each passage so it says how the system works **now**. The issue number only ever said why or when.

- "X (#123)" / "added by #123": drop the reference, keep the statement of fact.
- "Before #123 X did Y" / "since #123 X does Z": state only the current behavior (Z). Keep a "before" sentence only when it still matters today, for example for a developer who may still have an old local image tag or an old client. Then describe it by the observable condition or a version number, never by an issue number.
- "Decided by #NNN" / "Product decision: #NNN": drop the number and link to the doc that defines the rule (the spec entry or the module page). That doc becomes the only source.
- "Known gap until #NNN lands" / "first consumer: #39": rewrite as the current state. If the work is still open, describe what is missing in `docs/agents/future.md` instead of citing the number.
- Purely historical passages (they only tell how something came to be and say nothing about how the system works today): delete them.
- Never drop a fact. A sentence only goes if it says nothing about the present system.
- A table cell holding only an issue number: rename or drop that column. If a reference was the only pointer to where a rule is defined, replace it with a link to the defining doc.

### Out of scope (stay as they are)

- `docs/agents/issues/` and `docs/agents/plans/`: these are per-issue working files and record history on purpose.
- External references that explain a current caveat (for example `moby/moby#45610`, a Docker Engine bug). Keep them, written as the current condition ("Docker Engine < X has this bug") with the link as the source.
- Example data (for example the `"number": 12` / `.../issues/12` sample), which is not a reference to issue #12.
- Code markers quoted verbatim, such as `TODO(#324-migration)`: the marker still appears in the frontend and backend code, so it must stay greppable.
- Markdown anchors such as `#release-kerghan--the-production-image-on-docker-hub`.
- `CLAUDE.md`, `AGENTS.md` and the other top-level docs: they belong to #652, and `docs/agents/modules` and `backend` belong to #651.

### Testing strategy

Docs-only change, no code tests.

- Scan the area before and after for `github.com/<repo>/(issues|pull)/N`, `#NNN`, `issue|epic|PR #N` and relative links into `issues/` and `plans/`. Afterwards the scan finds nothing except the exclusions above (check anchors and verbatim code markers by eye).
- Check that no fact was lost: for every removed number, its sentence is either rewritten with the same information or deleted because it was purely historical.
- Relative links and anchors in the edited files still resolve.
- Run any tool through `docker-compose`; do not run package managers or language runtimes on the host.

## Benefits

- The architecture pages read as a description of the system, without sending readers to GitHub for context.
- Rules have one defining doc instead of a pointer to the issue that decided them.

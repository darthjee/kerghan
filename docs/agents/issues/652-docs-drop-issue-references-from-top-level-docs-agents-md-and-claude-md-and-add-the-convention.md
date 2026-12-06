# Issue: Docs: drop issue references from top-level docs, AGENTS.md and CLAUDE.md, and add the convention

## Description

Remove references to past issues and PRs from the top-level docs, `AGENTS.md` and `CLAUDE.md`, and add the convention that keeps them out of `docs/agents`.

Part of Epic #648, and its last sub-issue: the other three areas (`standalone`, `architecture`, `modules` and `backend`) are done, and their pages link to the ones changed here.

## Problem

`docs/agents` should describe the **current state** of the system, but the top-level pages, `AGENTS.md` and `CLAUDE.md` still cite past issues (`#295`, `epic #444`, `issue #479`, "First consumer: #39", ...). Those numbers only say why or when something happened; that history belongs to GitHub and git. Nothing written down stops new references from coming back.

## Solution

### Scope

Top-level pages of `docs/agents` (`product`, `specs`, `future`, `summary`, `index`, `contributing`, `flow`, `folder-structure`, `cache-warmer`, `external`, `environment-variables*`, `specs/*`), plus `AGENTS.md` and `CLAUDE.md`. A scan on `main` after #649–#651 found about 20 occurrences, all in these files (the `environment-variables/`, `external/` and `specs/` subfolders are already clean):

- `CLAUDE.md` and `AGENTS.md`: the GitHub-credentials boundary cites `#295 is the product decision`. Keep the meaning, drop the number: the integrations entry in `docs/agents/specs.md` is the decision.
- `docs/agents/product.md`:
  - "see #40's admin role/guard and #41's admin user-lookup/recovery-link tool": describe the admin role, the `@AdminOnly()` guard and the admin user-lookup/recovery-link tool directly, linking to the doc that defines them.
  - "Decided by #295" / "Decided by epic #444 / #483 / #366 / #389": drop the number and keep only the link to the defining module page.
- `docs/agents/specs.md`, "Completed specs" table: the "Product decision" column holds only issue numbers. Drop the column; "Now defined in" stays as the pointer.
- `docs/agents/future.md`:
  - Rewrite "the first worker issue (#479) is infrastructure only / ships no job" as the current state (the worker infrastructure exists, no real job runs on it yet).
  - Delete the three `**Source:** issue #479.` lines.
  - Change the page intro so each entry says what was deferred and why, no longer where it came from.
  - Keep `darthjee/navi#1006`: an external upstream request explaining a current gap, like the `moby/moby` case.
- `docs/agents/summary.md`: "First consumer: #39" becomes the current fact (the Mail module's consumer is the password-recovery email, which is implemented).

### Rewrite rule

Rewrite each passage so it states how the system works **now**; the issue number only ever pointed at why/when.

- "X (#123)" / "added by #123": drop the reference, keep the statement of fact.
- "Before #123 X did Y" / "since #123 X does Z": state only the current behavior (Z). Keep a "before" sentence only when it is still actionable today (for example a developer who may still hold an old local image tag or an old client); then describe it by the observable condition or a version number, never by an issue number.
- "Decided by #NNN" / "Product decision: #NNN": drop the number and link to the doc that defines the rule (the spec entry or the module page), which becomes the only source.
- "Known gap until #NNN lands" / "first consumer: #39": rewrite as current state; if the work is still open, describe what is missing in `docs/agents/future.md` rather than citing the number.
- Purely historical passages (they only narrate how something came to be and have no effect on how the system works today): delete them.
- Never drop a fact: a sentence only goes if it carries no information about the present system.
- A table cell holding only an issue number: rename or drop that column. A reference that was the only pointer to where a rule is defined becomes a link to the defining doc.

### Guardrail convention

- Add a rule to `docs/agents/contributing.md`: `docs/agents` describes the current state and never cites Kerghan issue or PR numbers (full GitHub URLs, `#NNN`, `issue|epic|PR #N`, or relative links to a specific file in `docs/agents/issues/` or `docs/agents/plans/`). State the rewrite rule above in short form and the same exclusions as the out-of-scope list below. This covers new `docs/agents/future.md` entries too: they record what and why, with no source issue.
- Add a one-line pointer to that rule in the `AGENTS.md` documentation rules, and bump the `AGENTS.md` `_Last updated: YYYY-MM-DD_` line, as `contributing.md` requires.
- No automated check in this issue. A lint or CI step needs an allow-list and a docs-only scan script; it is a separate follow-up if the convention proves insufficient.

### Out of scope (stay as they are)

- `docs/agents/issues/` and `docs/agents/plans/`: per-issue working artifacts, history by design.
- Navigation links to those folders as a whole (the `Plans` and `Issues` entries in `docs/agents/index.md` and `docs/agents/summary.md`): they point to the pipeline folders, not to a past issue.
- External references explaining a current caveat (for example `moby/moby#45610`, `darthjee/navi#1006`). Keep them, written as the current condition, with the link as the source.
- Illustrative example data (for example the `"number": 12` / `.../issues/12` sample in `backend/routes/issues/github-link.md`, or `#123` in the issues-rendering docs), which is not a reference to a past issue.
- Code markers and literal strings quoted verbatim, such as `TODO(#324-migration)`: the token is a literal string in the code and must stay greppable.
- Markdown anchors such as `#release-kerghan--the-production-image-on-docker-hub`.

### Testing strategy

Docs-only change, no code tests.

- Before/after scan of the area for `github.com/<repo>/(issues|pull)/N`, `#NNN`, `issue|epic|PR #N` and relative links into `issues/` and `plans/`. Afterwards it returns nothing in the area except the exclusions above (anchors, folder navigation links and verbatim code markers are filtered by eye).
- Review that no fact was lost: every removed number's sentence is rewritten with the same information or deleted for being purely historical.
- Relative links and anchors in the edited files still resolve; the `specs.md` table still renders with the dropped column.
- Run any tool through `docker-compose`; do not run package managers or language runtimes on the host.

## Benefits

- Closes Epic #648: `docs/agents`, `AGENTS.md` and `CLAUDE.md` describe only the present system, and each rule's definition is linked directly.
- The written convention keeps new issue references from coming back.

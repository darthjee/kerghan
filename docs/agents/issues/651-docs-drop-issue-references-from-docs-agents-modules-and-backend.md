# Issue: Docs: drop issue references from docs/agents/modules and backend

## Description

Part of Epic #648. Remove references to past issues and PRs from the module and backend route docs (`docs/agents/modules/` and `docs/agents/backend/`), and rewrite the affected passages to describe the current behavior. About 50 references, concentrated in `modules/issues*`, `backend/routes/issues*`, `modules/repositories*`, `modules/integrations*`, `modules/auth/*`, `modules/workers.md` and `modules/mail.md`.

## Problem

`docs/agents` should describe the **current state** of the system. These pages still carry references to past issues and PRs: full GitHub URLs, shorthand `#NNN` / `issue #N` / `epic #N` / `PR #N`, and relative links into `docs/agents/issues/` and `docs/agents/plans/` (e.g. `[#479](../issues/479-...)` in `modules/workers.md`, `[#39](../issues/39-...)` in `modules/mail.md`). Typical forms: "Product decision: #444", "added by #557", "Since #324 ...", "Done in #463", "Amends #444", "Who added it: #462", and table cells like "(#486)". Those belong to GitHub and git history, not to these pages.

## Expected Behavior

Every passage in the area states how the system works **now**, with no fact lost.

Rewrite rule:

- "X (#123)" / "added by #123": drop the reference, keep the statement of fact.
- "Before #123 X did Y" / "since #123 X does Z": state only the current behavior (Z). Keep a "before" sentence only when it is still actionable today (for example a developer who may still hold an old client); then describe it by the observable condition or a version number, never by an issue number.
- "Decided by #NNN" / "Product decision: #NNN" / "Amends #NNN": drop the number and link to the doc that defines the rule (the spec entry in `docs/agents/specs.md` or the module page), which becomes the only source.
- "Known gap until #NNN lands" / "first consumer: #39" / "#558 adds ...": rewrite as current state; if the work is still open, describe what is missing in `docs/agents/future.md` rather than citing the number.
- Purely historical passages ("Who added it", "Done in #463", "Owned by #463 ... #461 builds the emitter side only") that have no effect on how the system works today: delete them, keeping any present-tense fact they carry (e.g. which spec file covers a test).
- Never drop a fact: a sentence only goes if it carries no information about the present system.
- A table cell holding only an issue number: rename or drop that column; a trailing "(#486)" next to a real doc link is just dropped. A reference that was the only pointer to where a rule is defined becomes a link to the defining doc.

Out of scope (stay as they are):

- `docs/agents/issues/` and `docs/agents/plans/`: per-issue working artifacts, history by design.
- External references explaining a current caveat, such as the upstream Navi issues in `modules/workers.md` ("Not built" section). Keep them, but write each fully qualified (`darthjee/navi#1004`, `darthjee/navi#1005`, `darthjee/navi#1006`) so none reads as a Kerghan issue.
- Illustrative example data: the `"number": 12` / `.../issues/12` sample payload in `backend/routes/issues/github-link.md`, and the `12` / `#12` / `.../issues/12` accepted-input example in `modules/issues/frontend/linking-and-sync.md`.
- Code markers quoted verbatim, such as `TODO(#324-migration)` (in `modules/auth/routes.md`, `backend/routes/auth.md`, `backend/routes/auth/login.md`): the token is a literal string in the code and must stay greppable.
- Markdown anchors such as `#integration-selection`.

## Solution

Docs-only change by the architect, following the same approach as the sibling issues for `docs/agents/standalone` (#649) and `docs/agents/architecture` (#650): scan, rewrite each hit per the rule above, re-scan.

Testing strategy (no code tests):

- Before/after scan of the area for `github.com/<repo>/(issues|pull)/N`, `#NNN`, `issue|epic|PR #N` and relative links into `docs/agents/issues/` and `docs/agents/plans/`. Note that `docs/agents/modules/issues/` and `docs/agents/backend/routes/issues/` are doc folders about the Issues module, so links into them (e.g. `](issues/sync.md)`, `](../../issues/sync.md)` from inside `modules/`) are not hits; only links that resolve to `docs/agents/issues/` or `docs/agents/plans/` are. Afterwards the scan returns nothing in the area except the exclusions above (anchors and verbatim code markers are filtered by eye).
- Review that no fact was lost: every removed number's sentence is rewritten with the same information or deleted for being purely historical.
- Relative links and anchors in the edited files still resolve.
- Run any tool through `docker-compose`; do not run package managers or language runtimes on the host.

## Benefits

Module and route docs read as a description of the current system, consistent with the rest of `docs/agents` after #649 and #650, without readers having to chase GitHub history to understand a rule.

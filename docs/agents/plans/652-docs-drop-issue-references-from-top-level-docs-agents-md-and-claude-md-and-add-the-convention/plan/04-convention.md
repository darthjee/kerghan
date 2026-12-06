# Add the current-state convention

Add a `## Documentation` section to `docs/agents/contributing.md` (before "Definition of Done for PRs", or wherever it reads best) with a **Current state only** rule:

- `docs/agents` describes how the system works now. It never cites Kerghan issue or PR numbers: no `github.com/darthjee/kerghan/(issues|pull)/N` URLs, no `#NNN` / `issue #N` / `epic #N` / `PR #N`, no links to a specific file in `docs/agents/issues/` or `docs/agents/plans/`. History lives in GitHub and git.
- Short rewrite rule: state the fact without the number; describe a still-actionable "before" by observable condition or version; link a decision to the doc that defines it; describe open work in `docs/agents/future.md` by what is missing (entries record what and why, no source issue); delete purely historical passages.
- Exclusions: `docs/agents/issues/` and `docs/agents/plans/` themselves, navigation links to those folders, external references explaining a current caveat (for example `moby/moby#45610`), illustrative example data, code markers quoted verbatim (for example `TODO(#324-migration)`), and Markdown anchors.

In `AGENTS.md` Conventions, add one bullet after the English-only rule: "`docs/agents` describes the current state and never cites issue or PR numbers — see [Contributing](docs/agents/contributing.md#documentation)." Make the anchor match the heading actually added. Bump `_Last updated:_` to the date of the change.

Optionally mention the documentation section in the `contributing.md` line of `docs/agents/summary.md`, if that summary lists its sections.

## Files to Change
- `docs/agents/contributing.md` — new Documentation section with the rule and exclusions.
- `AGENTS.md` — pointer bullet and `_Last updated:_` bump.
- `docs/agents/summary.md` — (only if needed) Contributing abstract.

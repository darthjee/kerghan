# Issue: Enforce max-lines 300 on backend spec files

## Description

`backend/eslint.config.mjs` sets `max-lines: ['warn', { max: 300 }]` for source files but turns it **off** for `**/*.spec.ts`, `**/*.e2e-spec.ts` and `**/*.db-spec.ts`. The config's comment says "Test doubles/fixtures legitimately grow past the source file limit". Once the last spec splits of Epic #653 have merged, remove that override so specs fall under the same 300-line warning as source files.

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.

**Ordering**: blocked by #682 (`http-exception.filter.spec.ts`, 319 lines) and #683 (`integrations.service.test-connection.spec.ts`, 305 lines). These are the last open spec splits in #653 and the only backend specs currently over 300 lines. Start this issue only after both have merged.

## Problem

With the override in place, nothing flags a spec file that grows large, and many specs had grown well past 300 lines by the time Epic #653 started splitting them. Without the rule, specs will drift back over the limit unnoticed.

## Expected Behavior

- The `'max-lines': 'off'` override for spec files is removed from `backend/eslint.config.mjs`.
- Lint passes with no `max-lines` warning in any spec file. Any spec still over 300 lines at that point (one not in #653's list, or one that grew since) is either split here or tracked in a new follow-up issue linked from the PR.
- `docs/agents/architecture/backend.md` (ESLint stack line) and `docs/agents/architecture/backend/testing.md` (Unit specs) say that specs follow the 300-line limit too.
- Lint runs through `docker-compose` (never on the host).

## Solution

### Scope

- **In scope**: delete the `rules` block (the `'max-lines': 'off'` override and its comment) from the spec entry in `backend/eslint.config.mjs`, keeping that entry's jest `globals`. Specs then inherit `max-lines: ['warn', { max: 300 }]` from the TypeScript source block. Also update the docs (see Documentation below).
- **Out of scope**: making lint warnings fail CI. Backend lint runs `eslint src` with no `--max-warnings 0`, so `max-lines` is only advisory for source files and specs alike. Changing that affects every warn-level rule (`complexity`, `max-depth`, …) and belongs in a separate issue if wanted.
- **Out of scope**: the frontend. It already applies `max-lines: 300` to specs and has no override.

### Alternatives considered

- **Chosen**: the same `warn` at 300 lines as source files. This matches backend source and the frontend config, and it is the limit Epic #653 split specs down to.
- **Rejected**: `error` for specs only. Specs would then be stricter than source, which is inconsistent.
- **Rejected**: a higher limit for specs (e.g. 400). That would undo the purpose of #653.
- **Rejected**: `skipBlankLines`/`skipComments`. Keep the default counting so specs are measured exactly like source files.

### Edge cases

- **Specs that pass 300 lines before this lands**: at implementation time, list every `*.spec.ts`, `*.e2e-spec.ts` and `*.db-spec.ts` over 300 lines (`find backend/src -name '*spec.ts' | xargs wc -l`). Split one or two small offenders in this PR. Track anything larger in a follow-up issue linked from the PR.
- **Shared test support** (`tests/support/*.ts`, harnesses, fixtures) is not a spec file, so it is already under the source limit. Nothing changes for it.
- All backend specs live under `backend/src`, so `eslint src` already covers them. No lint target changes are needed.

### Backward compatibility

No runtime or build effect. Lint output changes only: an open branch that adds a long spec will show a `max-lines` warning, and CI still passes.

### Testing strategy

- Run backend lint through docker-compose (e.g. `docker-compose run --rm kerghan_tests yarn lint`, or whichever service the backend lint normally runs in) and confirm that no `max-lines` warning is reported for any spec file.
- Sanity check: temporarily pad a spec past 300 lines, confirm the warning appears, then revert. Do not commit this.
- No Jest changes; the suite runs as before.

### Documentation

- `docs/agents/architecture/backend.md`: on the ESLint line of the stack list, state the limits, as `frontend.md` does (max complexity 10, max 300 lines/file, applying to spec files too).
- `docs/agents/architecture/backend/testing.md`: add a sentence to the Unit specs section saying that specs fall under the same 300-line limit. An oversized spec is split by concern into several `*.spec.ts` files, with shared setup moved to `tests/support/`.

### Performance & security

Not applicable. This is a lint configuration change only.

## Benefits

- Keeps the gains of Epic #653: lint flags oversized specs as they grow.
- Backend specs, backend source and the frontend all follow the same file-size rule.

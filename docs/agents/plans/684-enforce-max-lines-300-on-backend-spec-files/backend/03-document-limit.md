# Document the limit for specs

Record that backend specs follow the same 300-line limit as source files, mirroring how `docs/agents/architecture/frontend.md` lists its ESLint limits ("max complexity 10, max 300 lines/file").

- `docs/agents/architecture/backend.md`: extend the ESLint bullet in the stack list (currently "ESLint (flat config, `typescript-eslint` + the same `complexity`/`jsdoc`/`import`/`sort-class-members` plugins used project-wide)") to state max complexity 10 and max 300 lines/file, and say the line limit applies to spec files too.
- `docs/agents/architecture/backend/testing.md`: in the **Unit specs** bullet of the `## Testing` section, add a sentence saying that spec files fall under the same 300-line `max-lines` warning as source. An oversized spec is split by concern into several spec files, with shared setup moved into the module's `tests/support/` harness.

Do not cite issue or PR numbers in these docs.

## Files to Change

- `docs/agents/architecture/backend.md` — state the ESLint limits, including specs.
- `docs/agents/architecture/backend/testing.md` — note the 300-line limit for specs and the split-by-concern convention.

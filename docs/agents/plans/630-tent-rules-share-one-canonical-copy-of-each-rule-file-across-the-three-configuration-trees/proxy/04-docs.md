# Update the docs

Replace every "three copies must stay byte-identical" description with the single-source layout.

## Files to Change
- `docs/agents/architecture/proxy.md` — "Dev vs. prod configuration" (dev loads probes/backend/redirects from the prod tree via `shared_rules`; standalone copies the prod rules at build time); the two "Three copies" bullets (backend, health probes) become "single source"; "Proxy end-to-end tests" (one run against the canonical file, plus `SharedRulesLayoutTest`).
- `.claude/agents/proxy.md` — scope lines for `proxy/dev_configuration/` (only `frontend.php` of its own) and `proxy/prod_configuration/` (canonical rules, also used by dev and standalone); the rule-order section notes where each file lives in dev.
- `docs/agents/folder-structure.md` — line 57 (`dev_configuration/`: `configure.php`, `locals.php`, `rules/frontend.php`), line 58 (`prod_configuration/`: canonical rules shared with dev and standalone), line 69 (`vault/tent/configuration/`: `configure.php`, `locals.php`; rules copied from `proxy/prod_configuration/rules/` at image build).
- `docs/agents/contributing.md` — line 93 points at `proxy/prod_configuration/rules/backend.php`.
- `docs/agents/architecture/backend/request-pipeline.md` — line 9 points at `proxy/prod_configuration/rules/backend.php`.

# Structural test against copies coming back

Add a PHPUnit test (no network, no Tent rules built) that reads the repository layout under `$KERGHAN_REPO_ROOT` (same root resolution as `RuleLoader`; reuse a small helper rather than duplicating the env lookup) and fails when a copy of a shared rule file reappears or the wiring is dropped:

- `standalone/vault/tent/configuration/rules/` does not exist, while `standalone/vault/tent/configuration/configure.php` does (guards against a missing mount making the check vacuous).
- `proxy/dev_configuration/rules/` contains exactly `frontend.php`.
- `proxy/dev_configuration/configure.php` contains `require_once __DIR__ . '/../shared_rules/probes.php'`, `.../backend.php` and `.../redirects.php`, in that order, after `rules/frontend.php`.
- `docker-compose.yml` mounts `./proxy/prod_configuration/rules:/var/www/html/shared_rules:ro` (text match on the line).
- `dockerfiles/kerghan_standalone/Dockerfile` contains `COPY proxy/prod_configuration/rules/ /vault/tent/configuration/rules/`, after `COPY standalone/vault/ /vault/`.
- The four canonical files exist in `proxy/prod_configuration/rules/`.

Each assertion message says what to do (e.g. "edit proxy/prod_configuration/rules/<file> instead of adding a copy"). Text matches are deliberate: the files are not PHP the test can load (compose/Dockerfile) or would need the whole Tent runtime (`configure.php`).

## Files to Change
- `proxy/extension/tests/proxy/SharedRulesLayoutTest.php` — new test.
- `proxy/extension/tests/support/RuleLoader.php` — optionally expose the root resolution (e.g. `RuleLoader::root()`) for reuse.

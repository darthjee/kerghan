# Proxy Plan: Proxy tests: load the real backend.php rule instead of mirroring it

Main plan: [plan.md](plan.md)

## Shared contracts

- Produce the canonical `rules/backend.php` described in [plan.md → Canonical `rules/backend.php`](plan.md#canonical-rulesbackendphp) in `proxy/dev_configuration/` and `proxy/prod_configuration/`. The standalone agent applies the same three edits to `standalone/vault/tent/configuration/rules/backend.php`, and `BackendRuleTest` (step 04) asserts all three are byte-identical.
- Rely on the existing `/kerghan` mounts and the CI `KERGHAN_REPO_ROOT`. Don't change `docker-compose.yml` or `.circleci/config.yml`.

## Steps

- [01 — Make dev and prod backend.php canonical](proxy/01-canonical-backend-rule.md)
- [02 — Add RuleLoader with unit tests](proxy/02-rule-loader.md)
- [03 — Migrate ProbeFallbackTest to RuleLoader](proxy/03-migrate-probe-fallback-test.md)
- [04 — Add BackendRuleTest](proxy/04-backend-rule-test.md)
- [05 — Convert the backend end-to-end tests and delete the mirror](proxy/05-convert-backend-tests.md)
- [06 — Update docs and prove the regression guard](proxy/06-docs-and-mutation-proof.md)

## CI Checks

- `proxy/`: `docker-compose run --rm proxy_tests` (CI job: `proxy_extension_tests`)
- `proxy/`: `docker-compose run --rm proxy_lint` (PSR-12 phpcs over `proxy/extension/lib`, `proxy/extension/tests`, `proxy/dev_configuration`, `proxy/prod_configuration`)

## Notes

- Tent 1.4.0 exposes `Configuration::getRules()` (public), and each `Tent\Models\Rule` keeps the raw handler array in the **protected** `handlerConfig` property. `Rule::build()` stores `$params['handler']` there, plus `prependMiddlewares` and `middlewares`. `ProxyRequestHandler`/`CurlHttpClient` keep their timeouts in private fields with no accessor. Step 04 reads `handlerConfig` via `ReflectionProperty`. If that ever breaks on a Tent upgrade, fall back to a text assertion on the file, as the issue allows.
- Every converted case runs once per tree, which adds about 5s to the suite (mainly `BackendHungTest`: 2 × 1s per tree).
- Keep the mounts read-only (`:ro`).
- `#630` (one canonical rule file shared by the three trees) is out of scope.

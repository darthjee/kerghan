# Update docs and prove the regression guard

## Docs

- `docs/agents/architecture/proxy.md`:
  - in "Backend timeouts", mention `'timeout' => $backendTimeout ?? 10`, and that `$backendTimeout` is optional and test-only, never set in `locals.php`;
  - add a "Three copies" / globals note for `backend.php`, matching the existing `probes.php` one: the three files must stay byte-identical; the file reads only `$backendHost` and `$cacheFolder`, plus the optional `$backendTimeout`; it only calls `Configuration::buildRule()`; `BackendRuleTest` asserts identity and shipped timeouts;
  - state that the proxy end-to-end tests load the real rule files from all three trees through `proxy/extension/tests/support/RuleLoader.php`.
- `docs/agents/architecture/security.md` items 2 and 3: replace "checks the chain on a mirror of the backend rule" and "it doesn't load the dev, production or standalone rule files, so a change to any of them must be copied into the test and reviewed by hand" with "loads the real `rules/backend.php` from all three trees".
- `docs/agents/architecture/infra/ci-jobs.md` (`proxy_extension_tests` row): "`ProbeFallbackTest` also reads `rules/probes.php`" becomes "the end-to-end tests also read `rules/probes.php` and `rules/backend.php`". This is a text-only edit; the job itself doesn't change.

## Regression-guard proof (manual; record in the PR description, do not commit)

Apply each mutation to **one** tree only, run `docker-compose run --rm proxy_tests`, record the failing cases, then revert:

1. Move `SetClientIpMiddleware` from `prependMiddlewares` to `middlewares` in `prod`. Expect `ClientIpForwardingTest`'s cache-refresh case to fail for `prod` only, and `BackendRuleTest` byte identity to fail.
2. Remove `CanonicalHostHeaderMiddleware` from `standalone`. Expect `HostHeaderForwardingTest` to fail for `standalone`, and byte identity to fail.
3. Change `maxAgeSeconds` in `dev`. Expect `BackendRuleTest` byte identity to fail.

Finish with a clean run: all green, with every converted case listed under `dev`, `prod` and `standalone` data sets.

## Files to Change

- `docs/agents/architecture/proxy.md`: `backend.php` copies, globals and loader.
- `docs/agents/architecture/security.md`: items 2–3 no longer say "mirror".
- `docs/agents/architecture/infra/ci-jobs.md`: `proxy_extension_tests` description.

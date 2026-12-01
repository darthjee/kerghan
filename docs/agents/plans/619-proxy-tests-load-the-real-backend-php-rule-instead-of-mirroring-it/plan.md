# Plan: Proxy tests: load the real backend.php rule instead of mirroring it

Issue: [619-proxy-tests-load-the-real-backend-php-rule-instead-of-mirroring-it.md](../../issues/619-proxy-tests-load-the-real-backend-php-rule-instead-of-mirroring-it.md)

## Overview

Replace the test mirror `proxy/extension/tests/support/BackendRuleFactory.php` with a shared `RuleLoader` that `require`s the real `rules/backend.php` (and `rules/probes.php`) from the dev, prod and standalone trees. The loader validates its inputs and enforces the rule-globals contract. The three `backend.php` copies become byte-identical and gain an optional, test-only `$backendTimeout` (default 10). A new `BackendRuleTest` locks byte identity and the shipped timeouts. Production behaviour is unchanged.

## Agents involved

- [proxy](proxy.md): dev and prod `backend.php`, `RuleLoader`, all proxy tests, and the proxy, security and CI docs.
- [standalone](standalone.md): `standalone/vault/tent/configuration/rules/backend.php`.

## Shared contracts

### Canonical `rules/backend.php`

All three copies (`proxy/dev_configuration/rules/backend.php`, `proxy/prod_configuration/rules/backend.php`, `standalone/vault/tent/configuration/rules/backend.php`) must end up **byte-identical**. Each agent applies exactly these three edits to its copies, starting from today's prod/standalone file:

1. **Imports.** The only `use` line is `use Tent\Configuration;`. Remove `use Tent\Models\Rule;`, `use Tent\Handlers\ProxyRequestHandler;`, `use Tent\Models\Server;` and `use Tent\Models\RequestMatcher;` (dev already lacks them).
2. **Timeout.** In the handler, `'timeout' => 10` becomes `'timeout' => $backendTimeout ?? 10`. Nothing else in the `Configuration::buildRule([...])` array changes.
3. **Docblock.** Insert these paragraphs immediately before the existing ` * Full strategy: docs/agents/architecture/caching.md` line, each followed by a ` *` blank docblock line, exactly as written:

```
 * This file reads only $backendHost and $cacheFolder (both required, set by
 * locals.php), plus the optional $backendTimeout (default 10). $backendTimeout
 * is test-only: never set it in locals.php. Only call Configuration::buildRule()
 * here (no functions, classes or constants), so the tests can load this file
 * on its own, more than once.
 *
 * The three copies of this file must stay byte-identical:
 * proxy/dev_configuration/rules/backend.php,
 * proxy/prod_configuration/rules/backend.php and
 * standalone/vault/tent/configuration/rules/backend.php. BackendRuleTest
 * asserts it.
 *
```

The proxy agent's `BackendRuleTest` (step 04) fails if the copies differ, so any mismatch shows up in review.

### Test infrastructure (unchanged)

The trees are read under `$KERGHAN_REPO_ROOT` (default `/kerghan`). `docker-compose.yml`'s `proxy_tests` and CircleCI's `proxy_extension_tests` already provide them (from #613). No mount, environment variable or CI change is needed.

## CI Checks

- `proxy/`: `docker-compose run --rm proxy_tests` (CI job: `proxy_extension_tests`)
- `proxy/`: `docker-compose run --rm proxy_lint` (PSR-12 phpcs)

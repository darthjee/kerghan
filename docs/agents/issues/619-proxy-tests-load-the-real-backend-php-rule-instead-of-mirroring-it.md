# Issue: Proxy tests: load the real backend.php rule instead of mirroring it

## Description

Follow-up of #613's testing discussion.

Work proposed here:

- Move every backend end-to-end test to the approach #613 introduced: load each tree's real `rules/backend.php` (via a shared `RuleLoader`) instead of the `BackendRuleFactory` mirror, and delete the mirror and its "keep in sync" notes.
- Make the three `backend.php` copies byte-identical, and lock that and the shipped timeouts in a new `BackendRuleTest`.
- Add an optional, test-only `$backendTimeout` global (default 10) so `BackendHungTest` can use a short timeout.
- Document and enforce which globals `backend.php` may read.
- Reuse the `proxy_tests` mounts and CI `KERGHAN_REPO_ROOT` that #613 added.

Details for each point are in the sections below.

### Current state (since the issue was first written)

- The inline copies have been consolidated: all five backend end-to-end tests (`ClientIpForwardingTest`, `BackendSetCookieForwardingTest`, `HostHeaderForwardingTest`, `BackendDownTest`, `BackendHungTest`) build the rule from one shared mirror, `proxy/extension/tests/support/BackendRuleFactory.php`, which is now the only "keep in sync" copy.
- #613 has landed: `proxy_tests` already mounts the three configuration trees read-only under `/kerghan` (overridable with `$KERGHAN_REPO_ROOT`), and `ProbeFallbackTest::loadProbeRule()` already loads a real rule file.

## Problem

The backend proxy end-to-end tests under `proxy/extension/tests/proxy/` (`ClientIpForwardingTest`, `BackendSetCookieForwardingTest`, `HostHeaderForwardingTest`, `BackendDownTest`, `BackendHungTest`) don't load Kerghan's real `rules/backend.php`. They build the rule from a test mirror, `support/BackendRuleFactory.php`, whose docblock says "keep them in sync".

So a change to any of the three real `backend.php` files (`proxy/dev_configuration/`, `proxy/prod_configuration/`, `standalone/vault/tent/configuration/`), such as a reordered or dropped `CanonicalHostHeaderMiddleware` or `SetClientIpMiddleware`, is invisible to the tests. `ClientIpForwardingTest` guards the standalone automatic-login trust chain and `HostHeaderForwardingTest` guards the client-`Host` boundary, so a silent divergence there matters.

#613 (merged) introduced the alternative for its `ProbeFallbackTest`: mount the three configuration trees read-only into `proxy_tests`, set the variables the rule needs (`$backendHost`, pointed at the stub), `require` the real rule file, and run every case against each tree with a data provider.

## Expected Behavior

- All five backend end-to-end tests run against all three real `backend.php` files.
- Changing the middleware order in any real `backend.php` in a way that breaks client-IP, `Host` or `Set-Cookie` forwarding fails the suite for that tree.
- The three `backend.php` copies are byte-identical, and the suite fails if they diverge.
- No mirror of `backend.php` remains under `proxy/extension/tests/`, and `BackendRuleFactory.php` is gone.
- Production behaviour is unchanged.

## Solution

### Scope

In scope:

- All five backend end-to-end tests listed above load the real `rules/backend.php` from each of the three trees (dev, prod, standalone), run through a data provider.
- `support/BackendRuleFactory.php` is deleted, along with every "keep in sync" note that points at it.
- `BackendHungTest` is included. How it gets a short timeout from a rule that hardcodes `timeout => 10` is still an open topic.

Out of scope:

- Changing the runtime behaviour of `backend.php` (middleware order, timeouts, cache settings), beyond what the hung-backend timeout topic may require.
- `probes.php` / `ProbeFallbackTest`, which already load the real rule, except for migrating `ProbeFallbackTest` to the shared loader (see "Shared loader").
- Other rule files (frontend/static rules).

### Hung-backend timeout

The real rule hardcodes `'timeout' => 10`. Loading it as-is would make each `BackendHungTest` case wait 10s, about 60s across 2 methods × 3 trees.

Decision: add an optional global to the rule.

- In all three `rules/backend.php`: `'timeout' => $backendTimeout ?? 10`. No `configure.php` sets `$backendTimeout`, so production keeps 10s.
- `BackendHungTest` sets `$backendTimeout = 1` before loading the real rule. This replaces the factory's `$timeout` argument.
- Because the override means the hung test no longer exercises the shipped value, add a check in `BackendRuleTest` (see below), per tree, that loads the rule *without* `$backendTimeout` and asserts the handler's `timeout` is 10 and `connect_timeout` is 2. Prefer reading the built rule through Tent. If Tent doesn't expose it, fall back to an assertion on the file's contents.
- `$backendTimeout` goes into the documented rule-globals contract as optional, test-only.

Rejected:
- Overriding the timeout after loading. It reaches into Tent internals and is fragile across Tent upgrades.
- Accepting the real 10s. It adds about 30–60s to the suite.
- Running a single real-10s case alongside the override. It costs extra time and reads worse than the value assertion.

### Copies stay identical

Today prod and standalone `backend.php` are identical to each other. dev lacks four unused `use` lines (`Tent\Models\Rule`, `Tent\Handlers\ProxyRequestHandler`, `Tent\Models\Server`, `Tent\Models\RequestMatcher`).

Decision: follow the `probes.php` precedent.

- Remove the four unused `use` lines from prod and standalone `backend.php`, so all three copies are byte-identical.
- State the rule in `backend.php`'s docblock ("The three copies of this file must stay byte-identical: …. BackendRuleTest asserts it.") and in `docs/agents/architecture/proxy.md`, next to the existing `probes.php` note.
- Add a new `proxy/extension/tests/proxy/BackendRuleTest.php` holding:
  - the byte-identity assertion across the three trees;
  - the per-tree shipped-values check from the hung-backend timeout section (`timeout` 10, `connect_timeout` 2, with `$backendTimeout` unset).

Rejected:
- No identity rule, relying only on the per-tree data provider. Any setting no test exercises (e.g. `maxAgeSeconds`, `skip_cache_header`) could drift silently.
- A structural comparison of built rule configs. It is more work and depends on Tent internals.

### Rule globals contract

The globals come from each tree's `locals.php`. `probes.php` already documents its contract ("reads no global other than `$backendHost`") in its docblock and in `docs/agents/architecture/proxy.md`.

Decision:

- **Document it.** The `backend.php` docblock (all three copies) and `proxy.md`'s `backend.php` section state that the file reads only `$backendHost` and `$cacheFolder` (required, set by `locals.php`), plus the optional, test-only `$backendTimeout` (default 10). It must stay that way so `BackendRuleTest` and the forwarding tests can load it on their own.
- **Enforce it.** The test loader `require`s the rule inside a method scope, so an undeclared global is only an "undefined variable" warning. `phpunit.xml` doesn't set `failOnWarning`, so the rule would silently be built with `null`. The loader installs a scoped `set_error_handler` that turns warnings into exceptions while it `require`s the file, then restores the previous handler. A new, undeclared global in `backend.php` then fails the suite.
- Out of scope: documenting the globals of `frontend.php` and `redirects.php` (`$staticRoot`, `$contentSecurityPolicy`), since no test loads them on their own.

Rejected: `failOnWarning="true"` suite-wide in `phpunit.xml`. It is stricter, but may surface unrelated warnings in other tests and widen the scope.

### Shared loader

Decision: add one support class, `proxy/extension/tests/support/RuleLoader.php`, loaded from `tests/bootstrap.php` (replacing `BackendRuleFactory`'s `require_once`). It owns what `ProbeFallbackTest` currently keeps privately:

- **Tree list:** the `dev` → `proxy/dev_configuration`, `prod` → `proxy/prod_configuration`, `standalone` → `standalone/vault/tent/configuration` map.
- **`treeProvider()`:** a static data provider that every test loading real rules points its `@dataProvider` at.
- **`path(string $tree, string $rule)`:** resolves the file under `$KERGHAN_REPO_ROOT` (default `/kerghan`). Also used by `BackendRuleTest`'s byte-identity check.
- **`load(string $tree, string $rule, array $globals)`:** fails if the file is missing, `extract()`s exactly the given globals into the method scope, and `require`s the file under the scoped warning-to-exception handler from "Rule globals contract", so the contract is enforced in one place.

The tests would call it like this:

```php
RuleLoader::load($tree, 'backend.php', [
    'backendHost' => $upstream->url(),
    'cacheFolder' => './cache',
    'backendTimeout' => 1,   // BackendHungTest only
]);
```

- `ProbeFallbackTest` migrates to it. Its private `TREES`, `treeProvider`, `probesFile` and `loadProbeRule` are removed, and `probes.php` also gains the warning enforcement.
- `Configuration::reset()` stays in each test's `setUp`/`tearDown`, and the loader never resets.

Rejected:
- Typed per-rule helpers (e.g. `loadBackend($tree, $host, $cache, ?$timeout)`). They duplicate the globals contract, which lives in the rule docblock.
- A base test class. The forwarding tests extend `TestCase` and the failure tests extend `BackendFailureTestCase`, so one base doesn't fit both.
- A trait. It would work, but static calls are simpler.

### Edge cases

1. **Missing tree or mount:** `RuleLoader::load()` / `path()` fails with an explicit "missing rule for the `<tree>` tree" message.
2. **Repeated loads in one process:** the loader uses `require`, never `require_once`. With `require_once`, every load after the first would be a silent no-op and the rule would not be registered. Re-requiring is only safe while rule files declare no functions, classes or constants, so the documented contract adds: rule files only call `Configuration::buildRule()` (`use` imports are fine).
3. **`extract()` collisions:** the loader `require`s the file from inside a `static` closure that receives only the file path, so the rule can't reach `$this` or the loader's locals. Inside it, call `extract($globals, EXTR_SKIP)` and throw if the number of extracted variables differs from `count($globals)`.
4. **Warning handler scope:** the previous error handler is restored in a `finally`. Only warnings and notices whose `$errfile` is the rule file itself are turned into exceptions; deprecations or warnings raised deeper inside Tent pass through unchanged.
5. **State between trees:** `Configuration::reset()` and the per-test scratch `./cache` folder stay in each test's `setUp`/`tearDown`, so each (test × tree) case starts clean. This includes `ClientIpForwardingTest`'s cache-refresh case. The stateless stub upstream may stay shared per class.
6. **`$backendTimeout = null`:** `??` falls back to 10.

Out of scope: pinning line endings (`.gitattributes` `eol=lf`) for the byte-identity check.

### Testing strategy

1. **Converted end-to-end tests.** `ClientIpForwardingTest`, `BackendSetCookieForwardingTest`, `HostHeaderForwardingTest`, `BackendDownTest` and `BackendHungTest` each gain `@dataProvider` → `RuleLoader::treeProvider()` and load the real `backend.php`. Their assertions stay as they are. Data-set names carry the tree, so a failure points at the drifted tree.
2. **`BackendRuleTest`** (no stubs):
   - the three `backend.php` copies are byte-identical;
   - per tree, loading without `$backendTimeout` yields `timeout` 10 and `connect_timeout` 2 (read through Tent if possible, otherwise a text assertion).
3. **`RuleLoader` unit tests.** `load()` delegates to a lower-level `requireFile(string $path, array $globals)`, tested against fixture rule files in `proxy/extension/tests/fixtures/rules/`:
   - an unknown tree key, or a `$rule` containing `/` or `..`, throws;
   - a missing file fails with the "missing rule" message;
   - a fixture reading an undeclared variable throws, and the previous error handler is restored afterwards, including when the rule throws;
   - a `$globals` key colliding with the closure's own parameter makes the `EXTR_SKIP` count check throw;
   - loading the same fixture twice runs it twice (guards against `require_once`);
   - a warning raised from a file other than the rule file is not converted.
4. **Regression-guard proof (manual, recorded in the PR description).** Apply each mutation in **one** tree, record which cases fail, then revert:
   - move `SetClientIpMiddleware` from `prependMiddlewares` to `middlewares`: `ClientIpForwardingTest`'s cache-refresh case fails for that tree only;
   - drop `CanonicalHostHeaderMiddleware`: `HostHeaderForwardingTest` fails for that tree only;
   - change `maxAgeSeconds`: `BackendRuleTest`'s byte-identity check fails.

   Automated mutation testing is out of scope.
5. **Acceptance checks:**
   - `docker-compose run proxy_tests` and CircleCI's `proxy_extension_tests` pass with no configuration changes;
   - `grep -rn "buildRule(" proxy/extension/tests` finds only fixtures;
   - `BackendRuleFactory.php` and every "keep in sync" note are gone.

### Backward compatibility

No user-visible or deployment change is expected:

- **Runtime:** `$backendTimeout ?? 10` keeps 10s everywhere, because no `locals.php` sets it. The standalone `locals.php` is committed and baked into the image. Removing the unused `use` lines has no runtime effect. The next prod and standalone images ship the edited `backend.php` with identical behaviour.
- **`$backendTimeout`:** keep the name. The `backend.php` docblock states that it is test-only and never set in `locals.php`. It is not added to `prod_configuration/locals.php.sample`. If an operator sets it anyway, the result is still a valid configuration.
- **Test infrastructure:** no new mounts or environment variables. docker-compose's `proxy_tests` mounts and CircleCI's `KERGHAN_REPO_ROOT=/tmp/checkout` (both from #613) already provide the trees. A missing tree fails with an explicit "missing rule" message, as `ProbeFallbackTest` already does.
- **`BackendRuleFactory` removal:** it is referenced only under `proxy/extension/tests/`, and no other doc mentions it.

### Performance & security

**Performance.** The suite adds roughly 5 seconds.
- Every converted case runs once per tree. Nearly all are fast local curl calls to a `php -S` stub, or to a refused port.
- The only time-bound cases are in `BackendHungTest`: 2 hung methods at the 1s `$backendTimeout` override plus 1 slow-but-timely request (200ms). That's about 2.2s today and about 6.6s across three trees.
- `BackendRuleTest` does no network I/O.
- Every case runs against all three trees, with no subsetting, because catching per-tree drift is the point.

**Security.**
- **Main gain:** `ClientIpForwardingTest` (the standalone automatic-login trust chain, via `SetClientIpMiddleware`) and `HostHeaderForwardingTest` (the client `Host` never reaching the backend, via `CanonicalHostHeaderMiddleware`) now test the shipped rule in every tree.
- **`$backendTimeout`:** an operator with a self-managed prod `locals.php` could set a large timeout and tie up workers when the backend hangs. This is accepted, because only someone who already controls the proxy configuration can do it. It is documented as test-only, and `BackendRuleTest` locks the shipped default of 10s.
- **Mounts:** the configuration trees stay mounted read-only (`:ro`) in `proxy_tests`.
- **Loader input validation:** `RuleLoader` throws on an unknown tree key, and accepts only a bare file name (no `/` or `..`) as `$rule`, so it never becomes a generic "require any path" helper.
- **`KERGHAN_REPO_ROOT`:** test-only, set by CI and compose. No concern.

### Alternative solutions

Chosen: load the real rule files through `RuleLoader`, and enforce byte identity across the three trees.

- **Keep `BackendRuleFactory` and add a test comparing it with the real files.** Rejected. A text comparison needs normalisation (parameterised timeout, formatting), and a structural one needs Tent internals. There would still be two sources of truth, and the tests would exercise the copy, not what ships.
- **A single canonical rule file shared by the three trees.** Out of scope. The trees ship in separate images with different build contexts, and symlinks don't survive `COPY`, so this is a build-level change that also covers `probes.php`. Spun off as #630. The byte-identity tests are the cheap guard until then.
- **Black-box integration tests against a running Tent container.** Rejected. They are slow, need CI orchestration and networking, and make cases like cache ageing hard to drive. `RuleLoader` already exercises the real file over real curl inside the Tent test image.
- **Status quo.** Rejected. It keeps the drift risk this issue exists to remove.

## Benefits

- The trust-boundary tests (`ClientIpForwardingTest`, `HostHeaderForwardingTest`) and the cookie, down and hung tests exercise the rule that actually ships, in every tree.
- There is no test mirror to keep in sync, and drift between the three `backend.php` copies fails the suite.
- The globals a rule file may read are documented and enforced, so the rule files stay loadable on their own.
- One shared `RuleLoader` serves every test that loads a real rule, including `ProbeFallbackTest`.

# Add BackendRuleTest

New `proxy/extension/tests/proxy/BackendRuleTest.php`. It starts no stub upstream and makes no network calls.

- `testBackendRuleCopiesAreByteIdentical`: `file_get_contents(RuleLoader::path($tree, 'backend.php'))` for the three trees are identical. Assert dev and prod each equal standalone, with a message naming the differing tree.
- `testShippedTimeouts` (`@dataProvider RuleLoader::treeProvider`):
  - `setUp`/`tearDown` run `Configuration::reset()`;
  - load with `['backendHost' => 'http://127.0.0.1:1/', 'cacheFolder' => './cache']`, deliberately **without** `backendTimeout`;
  - take the single rule from `Configuration::getRules()` and read its protected `handlerConfig` via `ReflectionProperty`;
  - assert `timeout === 10` and `connect_timeout === 2`.

  No request is made, so the host never needs to resolve, and no cache folder is created.

The class docblock explains why this test exists: `BackendHungTest` overrides `$backendTimeout`, so the shipped value is locked here. It also says the reflection read is a deliberate, test-only reach into Tent; fall back to a text assertion if Tent changes.

## Files to Change

- `proxy/extension/tests/proxy/BackendRuleTest.php`: new.

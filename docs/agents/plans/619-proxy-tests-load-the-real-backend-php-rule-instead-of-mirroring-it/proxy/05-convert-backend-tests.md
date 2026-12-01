# Convert the backend end-to-end tests and delete the mirror

Convert every user of `BackendRuleFactory` to load the real rule per tree:

- `ClientIpForwardingTest`, `BackendSetCookieForwardingTest`, `HostHeaderForwardingTest`:
  - each test method takes a `string $tree` from `RuleLoader::treeProvider()`. Where a method already has a data provider (for example `clientHeadersProvider`), cross it with the trees: a new provider builds `"<tree> / <case>"` keys and prepends the tree argument;
  - `setUp` keeps the scratch work dir and `Configuration::reset()` but no longer builds the rule;
  - each test calls a small private helper, `loadRule(string $tree)`, which runs `RuleLoader::load($tree, 'backend.php', ['backendHost' => self::$upstream->url(), 'cacheFolder' => './cache'])`, before sending.
- `BackendDownTest`: the same, with `backendHost` set to the unused-port URL.
- `BackendHungTest`: the same, with `'backendTimeout' => self::SHORT_TIMEOUT` added to the globals (it replaces the factory's third argument).

Keep every assertion as it is. Each class docblock drops the "rule comes from support/BackendRuleFactory.php … keep them in sync" paragraph and instead says that the test loads the real `rules/backend.php` from each tree through `RuleLoader`.

Then delete `proxy/extension/tests/support/BackendRuleFactory.php` and its `require_once` in `tests/bootstrap.php`.

Afterwards:

- `grep -rn "BackendRuleFactory\|keep them in sync" proxy/` finds nothing;
- `grep -rn "buildRule(" proxy/extension/tests` finds only fixtures, if any.

## Files to Change

- `proxy/extension/tests/proxy/ClientIpForwardingTest.php`: per-tree real rule.
- `proxy/extension/tests/proxy/BackendSetCookieForwardingTest.php`: per-tree real rule.
- `proxy/extension/tests/proxy/HostHeaderForwardingTest.php`: per-tree real rule.
- `proxy/extension/tests/proxy/BackendDownTest.php`: per-tree real rule.
- `proxy/extension/tests/proxy/BackendHungTest.php`: per-tree real rule, with `backendTimeout`.
- `proxy/extension/tests/support/BackendRuleFactory.php`: deleted.
- `proxy/extension/tests/bootstrap.php`: drop the factory's `require_once`.

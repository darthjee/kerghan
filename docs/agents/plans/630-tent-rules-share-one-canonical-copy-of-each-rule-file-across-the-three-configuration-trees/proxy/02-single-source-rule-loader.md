# Load rules from the single source in the tests

`RuleLoader` loads from one place now: `proxy/prod_configuration/rules/` under `$KERGHAN_REPO_ROOT`. Remove the tree dimension:

- `RuleLoader`: drop `TREES`, `treeProvider()` and `withTrees()`; `path(string $rule)` returns `<root>/proxy/prod_configuration/rules/<rule>` (keep the bare-file-name validation and the `/kerghan` default); `load(string $rule, array $globals)` (missing-file message no longer names a tree). `requireFile()` is unchanged. Update the class docblock (issue #630: single canonical copy).
- Every test using `@dataProvider \Tent\Tests\Support\RuleLoader::treeProvider` or `RuleLoader::withTrees([...])` drops the `$tree` parameter: plain tests, or the case array as the provider directly. Assertions stay the same.
- Delete `ProbeFallbackTest::testProbeRuleCopiesAreByteIdentical` and `BackendRuleTest::testBackendRuleCopiesAreByteIdentical` (and `BackendRuleTest::contents()` if then unused); reword both class docblocks.
- `RuleLoaderTest`: remove the `treeProvider`/`withTrees`/unknown-tree tests; adapt the path tests (`/some/root/proxy/prod_configuration/rules/backend.php`, default `/kerghan/proxy/prod_configuration/rules/probes.php`) and the fixture tests that build a temp root (create `proxy/prod_configuration/rules/` instead of `proxy/dev_configuration/rules/`).

## Files to Change
- `proxy/extension/tests/support/RuleLoader.php` — single source, no trees.
- `proxy/extension/tests/support/RuleLoaderTest.php` — follow the new API.
- `proxy/extension/tests/proxy/ProbeFallbackTest.php` — drop the tree dimension and the byte-identity test.
- `proxy/extension/tests/proxy/BackendRuleTest.php` — drop the tree dimension and the byte-identity test.
- `proxy/extension/tests/proxy/BackendDownTest.php` — drop `withTrees`/`treeProvider`.
- `proxy/extension/tests/proxy/BackendHungTest.php` — drop `withTrees`/`treeProvider`.
- `proxy/extension/tests/proxy/BackendSetCookieForwardingTest.php` — drop `treeProvider`.
- `proxy/extension/tests/proxy/ClientIpForwardingTest.php` — drop `withTrees`/`treeProvider`.
- `proxy/extension/tests/proxy/HostHeaderForwardingTest.php` — drop `withTrees`/`treeProvider`.
- `proxy/extension/tests/support/BackendFailureTestCase.php` — adapt if it passes a tree to `RuleLoader`.

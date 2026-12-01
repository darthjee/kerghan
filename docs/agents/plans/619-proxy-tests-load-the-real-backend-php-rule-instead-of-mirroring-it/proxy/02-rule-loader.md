# Add RuleLoader with unit tests

Add `Tent\Tests\Support\RuleLoader`, the single helper every test that loads a real rule file goes through. Require it from `tests/bootstrap.php` next to the other support files.

API (all static):

- `TREES`: `['dev' => 'proxy/dev_configuration', 'prod' => 'proxy/prod_configuration', 'standalone' => 'standalone/vault/tent/configuration']`.
- `treeProvider(): array`: `['dev' => ['dev'], 'prod' => ['prod'], 'standalone' => ['standalone']]`, used as a PHPUnit data provider. Data-set names carry the tree.
- `path(string $tree, string $rule): string` returns `<root>/<TREES[$tree]>/rules/<$rule>`, where `<root>` is `rtrim(getenv('KERGHAN_REPO_ROOT') ?: '/kerghan', '/')`. It throws `InvalidArgumentException` when:
  - `$tree` is not a key of `TREES`; or
  - `$rule` contains `/` or `..`, or is empty.

  Only a bare file name such as `backend.php` is accepted.
- `load(string $tree, string $rule, array $globals): void` resolves `path()`, throws if the file doesn't exist (message `missing rule <rule> for the <tree> tree`), then delegates to `requireFile()`.
- `requireFile(string $path, array $globals): void` is the low-level loader:
  - Install an error handler that turns `E_WARNING`, `E_NOTICE`, `E_USER_WARNING` and `E_USER_NOTICE` into an `ErrorException`, **only when `$errfile` is `$path`**. Anything else returns `false`, so PHP's normal handling applies.
  - Run `(static function (string $__rulePath, array $__ruleGlobals): void { if (extract($__ruleGlobals, EXTR_SKIP) !== count($__ruleGlobals)) { throw new InvalidArgumentException(...); } require $__rulePath; })($path, $globals);`. Never use `require_once`, because the same file is loaded once per test case. The closure is `static`, so the rule can't reach `$this`. `EXTR_SKIP` plus the count check rejects a global named like the closure's own parameters.
  - Restore the previous handler with `restore_error_handler()` in a `finally`.

The class docblock states the contract: rule files read only the globals they document, only call `Configuration::buildRule()`, and are loaded with `require`, not `require_once`. Add a PHPMD suppression for `StaticAccess` where needed, following the style of `BackendRuleFactory`.

Unit tests (`tests/support/RuleLoaderTest.php`), using fixture rule files under `tests/fixtures/rules/` that increment or read a counter instead of building real Tent rules wherever possible:

- an unknown tree key throws;
- a `$rule` containing `/`, or one containing `..`, throws;
- `load()` on a missing file throws with the "missing rule" message;
- a fixture that reads an undeclared variable throws `ErrorException`, and the previously installed error handler is still active afterwards (check with `set_error_handler`/`restore_error_handler` round-trip);
- a fixture that throws still leaves the previous handler restored;
- a `$globals` key equal to a closure parameter name (`__rulePath`) throws;
- loading the same fixture twice runs it twice;
- a warning raised from a *different* file (a fixture that `include`s a helper which triggers `E_USER_WARNING`) is not converted.

Check that the `tests/fixtures/` directory isn't itself picked up as a test suite. The `phpunit.xml` `<directory>tests</directory>` only collects `*Test.php`, so fixture names must not end in `Test.php`.

## Files to Change

- `proxy/extension/tests/support/RuleLoader.php`: new.
- `proxy/extension/tests/bootstrap.php`: `require_once` RuleLoader.
- `proxy/extension/tests/support/RuleLoaderTest.php`: new unit tests.
- `proxy/extension/tests/fixtures/rules/*.php`: new fixture rule files.

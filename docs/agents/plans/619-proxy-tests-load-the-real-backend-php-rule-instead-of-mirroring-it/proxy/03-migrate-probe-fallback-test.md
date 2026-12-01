# Migrate ProbeFallbackTest to RuleLoader

Replace `ProbeFallbackTest`'s private tree handling with the shared loader:

- delete `TREES`, `treeProvider()`, `probesFile()` and `loadProbeRule()`;
- point its `@dataProvider` annotations at `\Tent\Tests\Support\RuleLoader::treeProvider`;
- load with `RuleLoader::load($tree, 'probes.php', ['backendHost' => $backendHost])`;
- its byte-identity test reads the three files through `RuleLoader::path($tree, 'probes.php')`.

Update its class docblock. The sentence "#619 moves the other end-to-end tests to the same approach" becomes a pointer to `RuleLoader`. The assertions stay as they are. `probes.php` now also gets the undeclared-global enforcement.

## Files to Change

- `proxy/extension/tests/proxy/ProbeFallbackTest.php`: use `RuleLoader`, and drop the private loader code.

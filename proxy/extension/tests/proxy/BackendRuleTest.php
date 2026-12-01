<?php

namespace Tent\Tests\Proxy;

use PHPUnit\Framework\TestCase;
use ReflectionProperty;
use Tent\Configuration;
use Tent\Models\Rule;
use Tent\Tests\Support\RuleLoader;

/**
 * Locks what the end-to-end tests can't see in Kerghan's backend (`*.json`)
 * rule, rules/backend.php (issue #619). It starts no stub upstream and makes
 * no network call.
 *
 * - The three copies (proxy/dev_configuration, proxy/prod_configuration and
 *   standalone/vault/tent/configuration) are byte-identical, so a setting no
 *   end-to-end test exercises (such as `maxAgeSeconds` or
 *   `skip_cache_header`) can't drift in one tree.
 * - Each tree ships `timeout` 10 and `connect_timeout` 2. BackendHungTest
 *   overrides the test-only `$backendTimeout` global to keep the suite fast,
 *   so the shipped default is checked here, with `$backendTimeout` unset.
 *
 * Tent keeps the handler's timeouts in private fields with no accessor, so
 * the timeout check reads the built rule's protected `handlerConfig` through
 * reflection. That's a deliberate, test-only reach into Tent: if a Tent
 * upgrade breaks it, fall back to a text assertion on the rule file.
 *
 * Run via docker-compose:
 *   docker-compose run proxy_tests
 *
 * @SuppressWarnings(PHPMD.StaticAccess) RuleLoader is a static helper, and
 *     Configuration is Tent's static rule registry.
 */
class BackendRuleTest extends TestCase
{
    protected function setUp(): void
    {
        Configuration::reset();
    }

    protected function tearDown(): void
    {
        Configuration::reset();
    }

    /**
     * The three copies of rules/backend.php are byte-identical.
     */
    public function testBackendRuleCopiesAreByteIdentical(): void
    {
        $standalone = $this->contents('standalone');

        foreach (['dev', 'prod'] as $tree) {
            $this->assertSame(
                $standalone,
                $this->contents($tree),
                "the $tree tree's backend.php differs from the standalone one"
            );
        }
    }

    /**
     * Without `$backendTimeout`, the rule ships a 10s timeout and a 2s
     * connect timeout.
     *
     * @dataProvider \Tent\Tests\Support\RuleLoader::treeProvider
     */
    public function testShippedTimeouts(string $tree): void
    {
        // The handler is built lazily, on the first matching request, so the
        // host never needs to resolve and no cache folder is created.
        RuleLoader::load($tree, 'backend.php', [
            'backendHost' => 'http://127.0.0.1:1/',
            'cacheFolder' => './cache',
        ]);

        // getRules() always appends Tent's fallback (missing) rule.
        $rules = Configuration::getRules();
        $this->assertCount(2, $rules);

        $handlerConfig = $this->handlerConfig($rules[0]);

        $this->assertSame(10, $handlerConfig['timeout'] ?? null);
        $this->assertSame(2, $handlerConfig['connect_timeout'] ?? null);
    }

    private function contents(string $tree): string
    {
        $file = RuleLoader::path($tree, 'backend.php');
        $this->assertFileExists($file, "missing rule backend.php for the $tree tree");

        return file_get_contents($file);
    }

    /**
     * @return array<string, mixed> The handler array the rule was built with.
     */
    private function handlerConfig(Rule $rule): array
    {
        $property = new ReflectionProperty(Rule::class, 'handlerConfig');

        return $property->getValue($rule);
    }
}

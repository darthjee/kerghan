<?php

namespace Tent\Tests\Proxy;

use PHPUnit\Framework\TestCase;
use ReflectionProperty;
use Tent\Configuration;
use Tent\Models\Request;
use Tent\Models\Rule;
use Tent\Tests\Support\RuleLoader;

/**
 * Locks the recovery email rule, rules/recovery_email.php (issue #771): the
 * timeouts it ships, the single route it matches, and that the backend rule
 * keeps its own 10s. It starts no stub upstream and makes no network call.
 *
 * As in BackendRuleTest, the handler configuration is read through reflection
 * on the built rule, since Tent has no accessor for it.
 *
 * Run via docker-compose:
 *   docker-compose run proxy_tests
 *
 * @SuppressWarnings(PHPMD.StaticAccess) RuleLoader is a static helper, and
 *     Configuration is Tent's static rule registry.
 */
class RecoveryEmailRuleTest extends TestCase
{
    private const ROUTE = '/admin/users/42/send-recovery-email.json';

    protected function setUp(): void
    {
        Configuration::reset();
    }

    protected function tearDown(): void
    {
        Configuration::reset();
    }

    /**
     * The rule ships a 55s timeout and a 2s connect timeout, ignoring the
     * test-only `$backendTimeout` of the backend rule, and keeps the backend
     * rule's prepend middlewares.
     */
    public function testShippedConfiguration(): void
    {
        $this->loadRecoveryEmailRule();
        $this->loadBackendRule();

        $rules = Configuration::getRules();
        $recovery = $this->handlerConfig($rules[0]);
        $backend = $this->handlerConfig($rules[1]);

        $this->assertSame(55, $recovery['timeout'] ?? null);
        $this->assertSame(2, $recovery['connect_timeout'] ?? null);
        $this->assertSame('X-Skip-Cache', $recovery['skip_cache_header'] ?? null);
        $this->assertSame($backend['prependMiddlewares'], $recovery['prependMiddlewares']);
        $this->assertSame(10, $backend['timeout'] ?? null);
    }

    /**
     * A POST on the route, with any numeric id, matches.
     */
    public function testMatchesTheRoute(): void
    {
        $this->loadRecoveryEmailRule();
        $rule = Configuration::getRules()[0];

        $this->assertTrue($rule->match($this->request('POST', self::ROUTE)));
        $this->assertTrue($rule->match($this->request('POST', '/admin/users/7/send-recovery-email.json')));
    }

    /**
     * @return array<string, array{0: string, 1: string}> `[method, path]`.
     */
    public static function rejectedProvider(): array
    {
        return [
            'GET' => ['GET', self::ROUTE],
            'PUT' => ['PUT', self::ROUTE],
            'PATCH' => ['PATCH', self::ROUTE],
            'DELETE' => ['DELETE', self::ROUTE],
            'non-numeric id' => ['POST', '/admin/users/abc/send-recovery-email.json'],
            'partly numeric id' => ['POST', '/admin/users/4a/send-recovery-email.json'],
            'missing id' => ['POST', '/admin/users/send-recovery-email.json'],
            'user list' => ['POST', '/admin/users.json'],
            'user' => ['POST', '/admin/users/42.json'],
            'other admin action' => ['POST', '/admin/users/42/reset-password.json'],
            'extra prefix' => ['POST', '/api/admin/users/42/send-recovery-email.json'],
            'extra segment' => ['POST', self::ROUTE . '/extra.json'],
            'unescaped dot' => ['POST', '/admin/users/42/send-recovery-emailxjson'],
            'public recovery' => ['POST', '/users/recover.json'],
        ];
    }

    /**
     * Anything else is left to the next rules.
     *
     * @dataProvider rejectedProvider
     */
    public function testRejectsOtherRequests(string $method, string $path): void
    {
        $this->loadRecoveryEmailRule();

        $this->assertFalse(Configuration::getRules()[0]->match($this->request($method, $path)));
    }

    private function loadRecoveryEmailRule(): void
    {
        // The handler is built lazily, so the host never needs to resolve.
        RuleLoader::load('recovery_email.php', ['backendHost' => 'http://127.0.0.1:1/']);
    }

    private function loadBackendRule(): void
    {
        RuleLoader::load('backend.php', [
            'backendHost' => 'http://127.0.0.1:1/',
            'cacheFolder' => './cache',
        ]);
    }

    private function request(string $method, string $path): Request
    {
        return new Request(['requestMethod' => $method, 'requestPath' => $path]);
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

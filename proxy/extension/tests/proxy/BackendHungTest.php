<?php

namespace Tent\Tests\Proxy;

use Tent\Tests\Support\BackendFailureTestCase;
use Tent\Tests\Support\RuleLoader;
use Tent\Tests\Support\StubUpstreamServer;

/**
 * End-to-end check of what Kerghan's backend (`*.json`) rule answers when the
 * backend hangs (issue #617).
 *
 * The rule sets `connect_timeout` and `timeout` explicitly, so a hung backend
 * only holds an Apache/PHP worker for a bounded time. On Tent 1.4.0 a backend
 * slower than `timeout` must come back as an empty `504`, never as an empty
 * `200`, and it may not be written to the shared cache.
 *
 * The rule forwards to a stub upstream (`php -S`, see
 * support/upstream/hang_router.php) that sleeps before answering. Every case
 * runs against the real rules/backend.php of each configuration tree, loaded
 * through support/RuleLoader.php with the test-only `$backendTimeout` global
 * lowered to keep the hung cases about one second long; BackendRuleTest locks
 * the shipped 10s. BackendDownTest covers the `502` path.
 *
 * Run via docker-compose:
 *   docker-compose run proxy_tests
 *
 * @SuppressWarnings(PHPMD.StaticAccess) RuleLoader is a static helper.
 */
class BackendHungTest extends BackendFailureTestCase
{
    /**
     * Total timeout used for the hung-backend cases, in seconds.
     */
    private const SHORT_TIMEOUT = 1;

    private ?StubUpstreamServer $upstream = null;

    protected function tearDown(): void
    {
        // Stopping the server also ends a request it is still sleeping on.
        $this->upstream?->stop();
        $this->upstream = null;

        parent::tearDown();
    }

    /**
     * @return array<string, array{0: string, 1: string}> `[tree, method]`.
     */
    public static function hungMethodProvider(): array
    {
        return RuleLoader::withTrees([
            'GET' => ['GET'],
            'POST' => ['POST'],
        ]);
    }

    /**
     * A backend slower than `timeout` answers an empty `504`, and nothing is
     * cached.
     *
     * @dataProvider hungMethodProvider
     */
    public function testHungBackendAnswersEmpty504(string $tree, string $method): void
    {
        $this->startHangUpstream();
        $this->loadRule($tree);

        $response = $this->forward($method, '/hang/3000.json');

        $this->assertSame(504, $response->httpCode());
        $this->assertSame('', $response->body());
        $this->assertSame(0, $this->cachedFileCount('./cache'));
    }

    /**
     * Control: a backend that answers within `timeout` still gets through.
     *
     * @dataProvider \Tent\Tests\Support\RuleLoader::treeProvider
     */
    public function testSlowButTimelyBackendAnswers200(string $tree): void
    {
        $this->startHangUpstream();
        $this->loadRule($tree);

        $response = $this->forward('GET', '/hang/200.json');

        $this->assertSame(200, $response->httpCode());
        $this->assertSame(['sleptMs' => 200], json_decode($response->body(), true));
    }

    /**
     * Registers the tree's real rules/backend.php, pointed at the hanging
     * upstream, with the short timeout.
     */
    private function loadRule(string $tree): void
    {
        RuleLoader::load($tree, 'backend.php', [
            'backendHost' => $this->upstream->url(),
            'cacheFolder' => './cache',
            'backendTimeout' => self::SHORT_TIMEOUT,
        ]);
    }

    /**
     * Starts a fresh hanging upstream for this test only: `php -S` is
     * single-threaded, so a request it still sleeps on would delay the next
     * test's request.
     */
    private function startHangUpstream(): void
    {
        $this->upstream = new StubUpstreamServer(__DIR__ . '/../support/upstream/hang_router.php');
        $this->upstream->start();
    }
}

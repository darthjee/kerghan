<?php

namespace Tent\Tests\Proxy;

use Tent\Tests\Support\BackendFailureTestCase;
use Tent\Tests\Support\RuleLoader;

/**
 * End-to-end check of what Kerghan's backend (`*.json`) rule answers when the
 * backend is unreachable (issue #617).
 *
 * On Tent 1.4.0 an unreachable backend must come back as an empty `502`,
 * never as an empty `200`, and it may not be written to the shared cache.
 * Every case runs against the real rules/backend.php of each configuration
 * tree, loaded through support/RuleLoader.php with the upstream pointed at a
 * loopback port nothing listens on. BackendHungTest covers the `504` path.
 *
 * Run via docker-compose:
 *   docker-compose run proxy_tests
 *
 * @SuppressWarnings(PHPMD.StaticAccess) RuleLoader is a static helper.
 */
class BackendDownTest extends BackendFailureTestCase
{
    /**
     * @return array<string, array{0: string, 1: string, 2: string}> `[tree, method, path]`.
     */
    public static function requestProvider(): array
    {
        return RuleLoader::withTrees([
            'GET collection' => ['GET', '/projects.json'],
            'GET entity' => ['GET', '/projects/1.json'],
            'GET auth status' => ['GET', '/auth/status.json'],
            'POST' => ['POST', '/auth/login.json'],
            'DELETE' => ['DELETE', '/auth/logoff.json'],
        ]);
    }

    /**
     * An unreachable backend answers an empty `502`, and nothing is cached.
     *
     * @dataProvider requestProvider
     */
    public function testUnreachableBackendAnswersEmpty502(string $tree, string $method, string $path): void
    {
        $this->loadRule($tree);

        $response = $this->forward($method, $path);

        $this->assertSame(502, $response->httpCode());
        $this->assertSame('', $response->body());
        $this->assertSame(0, $this->cachedFileCount('./cache'));
    }

    /**
     * A repeated GET against an unreachable backend is still a `502`: the
     * first failure was not cached and served back as a success.
     *
     * @dataProvider \Tent\Tests\Support\RuleLoader::treeProvider
     */
    public function testRepeatedRequestToUnreachableBackendIsStill502(string $tree): void
    {
        $this->loadRule($tree);

        $this->forward('GET', '/projects.json');
        $response = $this->forward('GET', '/projects.json');

        $this->assertSame(502, $response->httpCode());
        $this->assertSame('', $response->body());
    }

    /**
     * Registers the tree's real rules/backend.php, pointed at an unused port.
     */
    private function loadRule(string $tree): void
    {
        RuleLoader::load($tree, 'backend.php', [
            'backendHost' => 'http://127.0.0.1:' . $this->unusedPort(),
            'cacheFolder' => './cache',
        ]);
    }

    /**
     * Asks the OS for a loopback TCP port and releases it, leaving nothing
     * listening there.
     */
    private function unusedPort(): int
    {
        $socket = stream_socket_server('tcp://127.0.0.1:0');
        $name = stream_socket_get_name($socket, false);
        fclose($socket);

        return (int) substr($name, strrpos($name, ':') + 1);
    }
}

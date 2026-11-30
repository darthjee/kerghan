<?php

namespace Tent\Tests\Proxy;

use FilesystemIterator;
use PHPUnit\Framework\TestCase;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use Tent\Configuration;
use Tent\Log\Logger;
use Tent\Log\NullLoggerInstance;
use Tent\Models\Request;
use Tent\Models\Response;
use Tent\Service\RequestProcessor;
use Tent\Tests\Support\BackendRuleFactory;
use Tent\Tests\Support\StubUpstreamServer;

/**
 * End-to-end check of what Kerghan's backend (`*.json`) rule answers when the
 * backend fails (issue #617).
 *
 * The rule sets `connect_timeout` and `timeout` explicitly, so a hung backend
 * only holds an Apache/PHP worker for a bounded time. On Tent 1.4.0 an
 * unreachable backend must come back as an empty `502` and a backend slower
 * than `timeout` as an empty `504`, never as an empty `200`, and neither may
 * be written to the shared cache.
 *
 * The request goes through the same path as Tent's `index.php`:
 * `RequestProcessor` picks the rule and the `default_proxy` handler forwards
 * it over real curl, either to a port nothing listens on or to a stub upstream
 * (`php -S`, see support/upstream/hang_router.php) that sleeps before
 * answering. The rule comes from support/BackendRuleFactory.php, with the
 * timeout lowered to keep the hung cases about one second long.
 *
 * Run via docker-compose:
 *   docker-compose run proxy_tests
 */
class BackendFailureTest extends TestCase
{
    /**
     * Total timeout used for the hung-backend cases, in seconds.
     */
    private const SHORT_TIMEOUT = 1;

    private string $workDir;
    private string $previousDir;
    private ?StubUpstreamServer $upstream = null;

    public static function setUpBeforeClass(): void
    {
        // Keep the handler's upstream debug lines out of the PHPUnit output.
        Logger::setInstance(new NullLoggerInstance());
    }

    protected function setUp(): void
    {
        // Run inside a scratch folder so the rule's relative './cache' never
        // touches the image's own working directory.
        $this->previousDir = getcwd();
        $this->workDir = sys_get_temp_dir() . '/kerghan_proxy_test_' . bin2hex(random_bytes(6));
        mkdir($this->workDir);
        chdir($this->workDir);

        Configuration::reset();
    }

    protected function tearDown(): void
    {
        // Stopping the server also ends a request it is still sleeping on.
        $this->upstream?->stop();
        $this->upstream = null;

        Configuration::reset();
        chdir($this->previousDir);
        $this->removeDir($this->workDir);
    }

    /**
     * @return array<string, array{0: string, 1: string}> `[method, path]`.
     */
    public static function requestProvider(): array
    {
        return [
            'GET collection' => ['GET', '/projects.json'],
            'GET entity' => ['GET', '/projects/1.json'],
            'GET auth status' => ['GET', '/auth/status.json'],
            'POST' => ['POST', '/auth/login.json'],
            'DELETE' => ['DELETE', '/auth/logoff.json'],
        ];
    }

    /**
     * An unreachable backend answers an empty `502`, and nothing is cached.
     *
     * @dataProvider requestProvider
     */
    public function testUnreachableBackendAnswersEmpty502(string $method, string $path): void
    {
        BackendRuleFactory::build('http://127.0.0.1:' . $this->unusedPort(), './cache');

        $response = $this->forward($method, $path);

        $this->assertSame(502, $response->httpCode());
        $this->assertSame('', $response->body());
        $this->assertSame(0, $this->cachedFileCount('./cache'));
    }

    /**
     * A repeated GET against an unreachable backend is still a `502`: the
     * first failure was not cached and served back as a success.
     */
    public function testRepeatedRequestToUnreachableBackendIsStill502(): void
    {
        BackendRuleFactory::build('http://127.0.0.1:' . $this->unusedPort(), './cache');

        $this->forward('GET', '/projects.json');
        $response = $this->forward('GET', '/projects.json');

        $this->assertSame(502, $response->httpCode());
        $this->assertSame('', $response->body());
    }

    /**
     * A backend slower than `timeout` answers an empty `504`, and nothing is
     * cached.
     *
     * @dataProvider hungMethodProvider
     */
    public function testHungBackendAnswersEmpty504(string $method): void
    {
        $this->startHangUpstream();
        BackendRuleFactory::build($this->upstream->url(), './cache', self::SHORT_TIMEOUT);

        $response = $this->forward($method, '/hang/3000.json');

        $this->assertSame(504, $response->httpCode());
        $this->assertSame('', $response->body());
        $this->assertSame(0, $this->cachedFileCount('./cache'));
    }

    /**
     * @return array<string, array{0: string}> `[method]`.
     */
    public static function hungMethodProvider(): array
    {
        return [
            'GET' => ['GET'],
            'POST' => ['POST'],
        ];
    }

    /**
     * Control: a backend that answers within `timeout` still gets through.
     */
    public function testSlowButTimelyBackendAnswers200(): void
    {
        $this->startHangUpstream();
        BackendRuleFactory::build($this->upstream->url(), './cache', self::SHORT_TIMEOUT);

        $response = $this->forward('GET', '/hang/200.json');

        $this->assertSame(200, $response->httpCode());
        $this->assertSame(['sleptMs' => 200], json_decode($response->body(), true));
    }

    /**
     * Processes a client request through the configured rules.
     */
    private function forward(string $method, string $path): Response
    {
        $request = new Request([
            'requestMethod' => $method,
            'requestPath' => $path,
            'query' => '',
            'body' => $method === 'GET' ? '' : '{}',
            'headers' => [
                'Host' => 'localhost:3000',
                'Content-Type' => 'application/json',
            ],
            'uploadedFiles' => [],
            'postFields' => [],
        ]);

        return RequestProcessor::handleRequest($request);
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

    /**
     * @return int The number of files under the cache folder (0 when it doesn't exist).
     */
    private function cachedFileCount(string $cacheFolder): int
    {
        if (!is_dir($cacheFolder)) {
            return 0;
        }

        $files = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator($cacheFolder, FilesystemIterator::SKIP_DOTS)
        );

        return iterator_count($files);
    }

    private function removeDir(string $dir): void
    {
        if (!is_dir($dir)) {
            return;
        }

        foreach (array_diff(scandir($dir), ['.', '..']) as $entry) {
            $path = $dir . '/' . $entry;
            is_dir($path) ? $this->removeDir($path) : unlink($path);
        }

        rmdir($dir);
    }
}

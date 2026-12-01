<?php

namespace Tent\Tests\Proxy;

use InvalidArgumentException;
use Tent\Models\Response;
use Tent\Service\ResponseSender;
use Tent\Tests\Support\BackendFailureTestCase;
use Tent\Tests\Support\StubUpstreamServer;

/**
 * End-to-end check of Kerghan's probe rule, rules/probes.php (issue #613).
 *
 * When the backend is unreachable (`502`) or hung (`504`), the probes
 * (`/health.json`, `/ready.json`) must still carry the Kerghan identity
 * marker, so `kerghan diagnose` can report "Kerghan, backend down". Any other
 * answer from the backend reaches the client unchanged, and nothing is cached.
 *
 * Unlike the other end-to-end tests, this one **loads the real rule file**
 * from each of the three configuration trees instead of mirroring it: it
 * locks the shipped timeouts (a hung backend must give a `504` before
 * diagnose's 3s `--max-time`) and the requirement that the three copies stay
 * byte-identical. #619 moves the other end-to-end tests to the same approach.
 *
 * The trees are read under `$KERGHAN_REPO_ROOT` (default `/kerghan`, where
 * docker-compose's proxy_tests mounts them). A missing file fails the test.
 *
 * The upstream is a stub (`php -S`, see support/upstream/probe_router.php)
 * whose behaviour comes from the `stub=` query parameter; `stub=echo` echoes
 * the request headers, so the test also checks what a forwarded probe sends
 * as `Host` and `X-Forwarded-For`.
 *
 * Run via docker-compose:
 *   docker-compose run proxy_tests
 */
class ProbeFallbackTest extends BackendFailureTestCase
{
    private const TREES = [
        'dev' => 'proxy/dev_configuration',
        'prod' => 'proxy/prod_configuration',
        'standalone' => 'standalone/vault/tent/configuration',
    ];

    private const HEALTH_BODY = '{"app":"kerghan","status":"down"}';
    private const READY_BODY =
        '{"app":"kerghan","status":"down","checks":{"database":"unknown","workers":"unknown"}}';

    /**
     * The connecting peer's address. Deliberately not the loopback address the
     * stub upstream is reached through, so the two can't be confused.
     */
    private const REMOTE_ADDR = '192.0.2.44';

    private ?StubUpstreamServer $upstream = null;

    protected function tearDown(): void
    {
        // Stopping the server also ends a request it is still sleeping on.
        $this->upstream?->stop();
        $this->upstream = null;

        parent::tearDown();
    }

    /**
     * @return array<string, array{0: string}> `[tree]`.
     */
    public static function treeProvider(): array
    {
        return array_map(fn (string $tree): array => [$tree], array_combine(
            array_keys(self::TREES),
            array_keys(self::TREES)
        ));
    }

    /**
     * The three copies of rules/probes.php are byte-identical.
     */
    public function testProbeRuleCopiesAreByteIdentical(): void
    {
        $hashes = [];

        foreach (array_keys(self::TREES) as $tree) {
            $file = $this->probesFile($tree);
            $this->assertFileExists($file);
            $hashes[$tree] = hash_file('sha256', $file);
        }

        $this->assertCount(1, array_unique($hashes), 'probes.php copies differ: ' . json_encode($hashes));
    }

    /**
     * An unreachable backend gives `502` and the pinned body on both probes,
     * with exactly the three fallback headers.
     *
     * @dataProvider treeProvider
     */
    public function testUnreachableBackendGivesPinnedBodies(string $tree): void
    {
        $this->loadProbeRule($tree, $this->unreachableHost());

        foreach (['/health.json' => self::HEALTH_BODY, '/ready.json' => self::READY_BODY] as $path => $body) {
            $response = $this->forward('GET', $path);

            $this->assertSame(502, $response->httpCode(), $path);
            $this->assertSame($body, $response->body(), $path);
            $this->assertSame($this->fallbackHeaders($body), $this->emittedHeaders($response), $path);
        }
    }

    /**
     * A hung backend gives `504` and the pinned body before diagnose's 3s
     * `--max-time` runs out.
     *
     * @dataProvider treeProvider
     */
    public function testHungBackendGivesPinnedBodyInTime(string $tree): void
    {
        $this->loadProbeRule($tree, $this->startUpstream());

        $start = microtime(true);
        $response = $this->forward('GET', '/health.json', 'stub=hang');
        $elapsed = microtime(true) - $start;

        $this->assertSame(504, $response->httpCode());
        $this->assertSame(self::HEALTH_BODY, $response->body());
        $this->assertSame($this->fallbackHeaders(self::HEALTH_BODY), $this->emittedHeaders($response));
        $this->assertLessThan(3.0, $elapsed);
    }

    /**
     * @return array<string, array{0: string, 1: string, 2: string, 3: int, 4: string}>
     *     `[tree, path, stub, status, body]`.
     */
    public static function passthroughProvider(): array
    {
        $cases = [
            'ok' => ['/health.json', 'ok', 200, '{"app":"kerghan","status":"ok","version":"0.0.0"}'],
            'not_ready' => [
                '/ready.json',
                'not_ready',
                503,
                '{"app":"kerghan","status":"error","checks":{"database":"error","workers":"ok"}}',
            ],
            'not_found' => ['/health.json', 'not_found', 404, '{"statusCode":404}'],
            'crash' => ['/ready.json', 'crash', 500, '{"statusCode":500}'],
        ];
        $data = [];

        foreach (array_keys(self::TREES) as $tree) {
            foreach ($cases as $name => $case) {
                $data["$tree $name"] = array_merge([$tree], $case);
            }
        }

        return $data;
    }

    /**
     * Any answer the backend actually gives reaches the client unchanged.
     *
     * @dataProvider passthroughProvider
     */
    public function testBackendAnswersPassThrough(
        string $tree,
        string $path,
        string $stub,
        int $status,
        string $body
    ): void {
        $this->loadProbeRule($tree, $this->startUpstream());

        $response = $this->forward('GET', $path, 'stub=' . $stub);

        $this->assertSame($status, $response->httpCode());
        $this->assertSame($body, $response->body());
    }

    /**
     * HEAD on a probe is matched by the probe rule, so it reaches the
     * `default_proxy` handler (an unmatched request would get Tent's missing
     * response instead).
     *
     * Tent 1.4.0's curl client has no HEAD executor: it throws before any
     * upstream call, and Tent's `index.php` answers a `500`, whatever the
     * backend's state. That was already so under rules/backend.php. When a
     * Tent release adds HEAD, this test fails: replace it with a `502` plus
     * rewritten-headers assertion.
     *
     * @dataProvider treeProvider
     */
    public function testHeadIsMatchedButUnsupportedByTent(string $tree): void
    {
        $this->loadProbeRule($tree, $this->unreachableHost());

        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('Unsupported HTTP method: HEAD');

        $this->forward('HEAD', '/health.json');
    }

    /**
     * A query string doesn't stop the rewrite, and isn't echoed.
     *
     * @dataProvider treeProvider
     */
    public function testQueryStringStillGivesPinnedBody(string $tree): void
    {
        $this->loadProbeRule($tree, $this->unreachableHost());

        $response = $this->forward('GET', '/health.json', 'x=1');

        $this->assertSame(502, $response->httpCode());
        $this->assertSame(self::HEALTH_BODY, $response->body());
    }

    /**
     * @return array<string, array{0: string, 1: string, 2: string}> `[tree, method, path]`.
     */
    public static function unmatchedProvider(): array
    {
        $data = [];

        foreach (array_keys(self::TREES) as $tree) {
            $data["$tree POST /health.json"] = [$tree, 'POST', '/health.json'];
            $data["$tree GET /HEALTH.json"] = [$tree, 'GET', '/HEALTH.json'];
        }

        return $data;
    }

    /**
     * Other methods and other casings are not handled by the probe rule: with
     * only that rule loaded, Tent finds no match.
     *
     * @dataProvider unmatchedProvider
     */
    public function testOtherRequestsAreNotMatched(string $tree, string $method, string $path): void
    {
        $this->loadProbeRule($tree, $this->unreachableHost());

        $response = $this->forward($method, $path);

        $this->assertNotSame(502, $response->httpCode());
        $this->assertNotSame(504, $response->httpCode());
        $this->assertStringNotContainsString('kerghan', $response->body());
    }

    /**
     * A successful probe is never written to the cache.
     *
     * @dataProvider treeProvider
     */
    public function testSuccessfulProbeIsNotCached(string $tree): void
    {
        $this->loadProbeRule($tree, $this->startUpstream());

        $response = $this->forward('GET', '/health.json', 'stub=ok');

        $this->assertSame(200, $response->httpCode());
        $this->assertSame(0, $this->cachedFileCount('./cache'));
    }

    /**
     * @return array<string, array{0: string, 1: array<string, string>}> `[tree, client headers]`.
     */
    public static function forwardedHeadersProvider(): array
    {
        $cases = [
            'forged chain' => ['Host' => 'client.example', 'X-Forwarded-For' => '203.0.113.9, 198.51.100.7'],
            'forged entries under two casings' => [
                'host' => 'client.example',
                'HOST' => 'other.example',
                'X-Forwarded-For' => '203.0.113.9',
                'x-forwarded-for' => '198.51.100.7',
            ],
            'no client header' => [],
        ];
        $data = [];

        foreach (array_keys(self::TREES) as $tree) {
            foreach ($cases as $name => $headers) {
                $data["$tree $name"] = [$tree, $headers];
            }
        }

        return $data;
    }

    /**
     * A forwarded probe reaches the backend with a single `Host` naming the
     * backend itself, and a single `X-Forwarded-For` holding only the
     * request's `REMOTE_ADDR`: whatever the client sent is replaced, as on
     * the backend (`*.json`) rule.
     *
     * @dataProvider forwardedHeadersProvider
     *
     * @param array<string, string> $clientHeaders Headers sent by the client.
     */
    public function testForwardedProbeCarriesOnlyTrustworthyHeaders(string $tree, array $clientHeaders): void
    {
        $upstreamUrl = $this->startUpstream();
        $upstreamHost = substr($upstreamUrl, strlen('http://'));
        $this->loadProbeRule($tree, $upstreamUrl);

        $previousRemoteAddr = $_SERVER['REMOTE_ADDR'] ?? null;
        $_SERVER['REMOTE_ADDR'] = self::REMOTE_ADDR;

        try {
            $response = $this->forward('GET', '/health.json', 'stub=echo', $clientHeaders);
        } finally {
            if ($previousRemoteAddr === null) {
                unset($_SERVER['REMOTE_ADDR']);
            } else {
                $_SERVER['REMOTE_ADDR'] = $previousRemoteAddr;
            }
        }

        $this->assertSame(200, $response->httpCode());
        $received = json_decode($response->body(), true);

        $this->assertSame(['Host' => $upstreamHost], $this->headersNamed($received, 'Host'));
        $this->assertSame($upstreamHost, $received['host']);
        $this->assertSame(
            ['X-Forwarded-For' => self::REMOTE_ADDR],
            $this->headersNamed($received, 'X-Forwarded-For')
        );
        $this->assertSame(self::REMOTE_ADDR, $received['forwardedFor']);
    }

    /**
     * @param array{headers: array<string, string>} $received What the upstream received.
     * @return array<string, string> The received headers with that name, whatever their casing.
     */
    private function headersNamed(array $received, string $name): array
    {
        return array_filter(
            $received['headers'],
            static fn(string $header): bool => strcasecmp($header, $name) === 0,
            ARRAY_FILTER_USE_KEY
        );
    }

    /**
     * Registers the tree's real rules/probes.php with `$backendHost` set.
     * The file reads no other global.
     *
     * @SuppressWarnings(PHPMD.UnusedLocalVariable) $backendHost is read by
     *     the required rule file.
     */
    private function loadProbeRule(string $tree, string $backendHost): void
    {
        $file = $this->probesFile($tree);
        $this->assertFileExists($file, "missing probe rule for the $tree tree");

        require $file;
    }

    private function probesFile(string $tree): string
    {
        $root = rtrim(getenv('KERGHAN_REPO_ROOT') ?: '/kerghan', '/');

        return $root . '/' . self::TREES[$tree] . '/rules/probes.php';
    }

    /**
     * Starts a fresh stub upstream for this test only: `php -S` is
     * single-threaded, so a request it still sleeps on would delay the next
     * test's request.
     */
    private function startUpstream(): string
    {
        $this->upstream = new StubUpstreamServer(__DIR__ . '/../support/upstream/probe_router.php');
        $this->upstream->start();

        return $this->upstream->url();
    }

    /**
     * A loopback URL with nothing listening on its port.
     */
    private function unreachableHost(): string
    {
        $socket = stream_socket_server('tcp://127.0.0.1:0');
        $name = stream_socket_get_name($socket, false);
        fclose($socket);

        return 'http://127.0.0.1:' . substr($name, strrpos($name, ':') + 1);
    }

    /**
     * @return string[] The exact headers of a rewritten probe answer.
     */
    private function fallbackHeaders(string $body): array
    {
        return [
            'Content-Type: application/json',
            'Cache-Control: no-store',
            'Content-Length: ' . strlen($body),
        ];
    }

    /**
     * Sends the response through Tent's ResponseSender and records the
     * header lines it emits.
     *
     * @return string[]
     */
    private function emittedHeaders(Response $response): array
    {
        $emitted = [];
        $sender = new ResponseSender(
            function (string $line) use (&$emitted): void {
                $emitted[] = $line;
            },
            function (int $code): void {
            },
            fn (): array => [false, '', 0]
        );

        ob_start();
        $sender->send($response);
        ob_end_clean();

        return $emitted;
    }
}

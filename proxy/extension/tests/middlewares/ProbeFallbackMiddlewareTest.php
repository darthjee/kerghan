<?php

namespace Tent\Middlewares\Tests;

use PHPUnit\Framework\TestCase;
use Tent\Middlewares\ProbeFallbackMiddleware;
use Tent\Models\Request;
use Tent\Models\Response;

/**
 * Unit tests for ProbeFallbackMiddleware.
 *
 * Run via docker-compose:
 *   docker-compose run proxy_tests
 */
class ProbeFallbackMiddlewareTest extends TestCase
{
    private const HEALTH_BODY = '{"app":"kerghan","status":"down"}';
    private const READY_BODY =
        '{"app":"kerghan","status":"down","checks":{"database":"unknown","workers":"unknown"}}';

    private const UPSTREAM_HEADERS = [
        'Set-Cookie: session=abc; HttpOnly',
        'Server: nginx',
        'X-Powered-By: Express',
        'Content-Length: 0',
    ];

    /**
     * Builds a Response around a Request of the given path and query.
     */
    private function makeResponse(
        int $httpCode,
        string $path,
        string $body = '',
        array $headers = [],
        string $query = ''
    ): Response {
        $request = new Request([
            'requestMethod' => 'GET',
            'requestPath' => $path,
            'query' => $query,
            'headers' => [],
        ]);

        return new Response([
            'httpCode' => $httpCode,
            'body' => $body,
            'headers' => $headers,
            'request' => $request,
        ]);
    }

    /**
     * @return array<string, array{int, string, string}>
     */
    public static function fallbackProvider(): array
    {
        return [
            '502 on /health.json' => [502, '/health.json', self::HEALTH_BODY],
            '504 on /health.json' => [504, '/health.json', self::HEALTH_BODY],
            '502 on /ready.json' => [502, '/ready.json', self::READY_BODY],
            '504 on /ready.json' => [504, '/ready.json', self::READY_BODY],
        ];
    }

    /**
     * A 502/504 on a probe path gets the pinned body, keeps its status and
     * carries exactly the three fallback headers.
     *
     * @dataProvider fallbackProvider
     */
    public function testRewritesGatewayFailureOnProbePath(int $httpCode, string $path, string $expectedBody): void
    {
        $response = $this->makeResponse($httpCode, $path);

        $result = (new ProbeFallbackMiddleware())->processResponse($response);

        $this->assertSame($httpCode, $result->httpCode());
        $this->assertSame($expectedBody, $result->body());
        $this->assertSame([
            'Content-Type: application/json',
            'Cache-Control: no-store',
            'Content-Length: ' . strlen($expectedBody),
        ], $result->headers());
    }

    /**
     * Upstream headers are all dropped on a rewrite.
     *
     * @dataProvider fallbackProvider
     */
    public function testDropsUpstreamHeaders(int $httpCode, string $path, string $expectedBody): void
    {
        $response = $this->makeResponse($httpCode, $path, '', self::UPSTREAM_HEADERS);

        $result = (new ProbeFallbackMiddleware())->processResponse($response);

        $this->assertSame([
            'Content-Type: application/json',
            'Cache-Control: no-store',
            'Content-Length: ' . strlen($expectedBody),
        ], $result->headers());

        $joined = implode("\n", $result->headers());
        $this->assertStringNotContainsString('Set-Cookie', $joined);
        $this->assertStringNotContainsString('Server', $joined);
        $this->assertStringNotContainsString('X-Powered-By', $joined);
        $this->assertStringNotContainsString('Content-Length: 0', $joined);
    }

    /**
     * @return array<string, array{int, string, string}>
     */
    public static function untouchedProvider(): array
    {
        return [
            '200 on /health.json' => [200, '/health.json', '{"app":"kerghan","status":"ok"}'],
            '200 on /ready.json' => [200, '/ready.json', '{"app":"kerghan","status":"ready"}'],
            '503 on /ready.json' => [503, '/ready.json', '{"app":"kerghan","status":"not_ready"}'],
            '404 on /health.json' => [404, '/health.json', ''],
            '500 on /health.json' => [500, '/health.json', 'boom'],
            '500 on /ready.json' => [500, '/ready.json', 'boom'],
            '502 on /projects.json' => [502, '/projects.json', ''],
            '504 on /projects.json' => [504, '/projects.json', ''],
        ];
    }

    /**
     * Other statuses on probe paths, and any status on non-probe paths, come
     * back unchanged.
     *
     * @dataProvider untouchedProvider
     */
    public function testLeavesOtherResponsesUnchanged(int $httpCode, string $path, string $body): void
    {
        $response = $this->makeResponse($httpCode, $path, $body, self::UPSTREAM_HEADERS);

        $result = (new ProbeFallbackMiddleware())->processResponse($response);

        $this->assertSame($httpCode, $result->httpCode());
        $this->assertSame($body, $result->body());
        $this->assertSame(self::UPSTREAM_HEADERS, $result->headers());
    }

    /**
     * The query string neither prevents the rewrite nor leaks into the body.
     */
    public function testIgnoresQueryString(): void
    {
        $response = $this->makeResponse(502, '/health.json', '', [], 'x=1&y=<script>');

        $result = (new ProbeFallbackMiddleware())->processResponse($response);

        $this->assertSame(self::HEALTH_BODY, $result->body());
        $this->assertStringNotContainsString('script', $result->body());
        $this->assertStringNotContainsString('script', implode("\n", $result->headers()));
    }

    /**
     * build() returns an instance, ignoring its attributes.
     *
     * @SuppressWarnings(PHPMD.StaticAccess) ProbeFallbackMiddleware::build()
     *     is the static factory contract mandated by the Tent middleware
     *     framework; this test exists specifically to exercise it.
     */
    public function testBuildReturnsInstance(): void
    {
        $middleware = ProbeFallbackMiddleware::build([]);

        $this->assertInstanceOf(ProbeFallbackMiddleware::class, $middleware);

        $result = $middleware->processResponse($this->makeResponse(504, '/ready.json'));

        $this->assertSame(self::READY_BODY, $result->body());
    }
}

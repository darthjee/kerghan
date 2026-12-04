<?php

namespace Tent\Tests\Proxy;

use PHPUnit\Framework\TestCase;
use Tent\Configuration;
use Tent\Log\Logger;
use Tent\Log\NullLoggerInstance;
use Tent\Models\Request;
use Tent\Models\Response;
use Tent\Service\RequestProcessor;
use Tent\Service\ResponseSender;
use Tent\Tests\Support\RuleLoader;

/**
 * End-to-end check of the OAuth App / GitHub App callback landing rule in
 * rules/frontend.php (issue #623).
 *
 * GitHub redirects the browser to `/integrations/oauth_app/callback` and
 * `/integrations/github_app/callback` with `?code=...&state=...` in the
 * query. The production host is shared hosting whose access log uses the
 * `combined` format, which records the `Referer` of every request. The
 * landing's `Referrer-Policy: no-referrer` keeps the callback's `code` and
 * `state` out of the `Referer` of the SPA's follow-up requests (assets, the
 * `*.json` calls), and so out of that log. A regression there would multiply
 * the exposure the issue accepts, so this test fails if the header, or the
 * `Cache-Control: no-store` and Content-Security-Policy that go with it,
 * goes away, or if the landing stops serving `index.html` directly.
 *
 * It loads the real rule file through support/RuleLoader.php, with a fixture
 * `static/index.html` as the static root, and drives real GET requests
 * through Tent's `RequestProcessor`. The negative case confirms the rule's
 * `exact` matcher: a path that only shares the prefix isn't served by it.
 *
 * Run via docker-compose:
 *   docker-compose run proxy_tests
 *
 * @SuppressWarnings(PHPMD.StaticAccess) RuleLoader, Configuration and
 *     RequestProcessor are Tent's / the suite's static entry points.
 */
class CallbackLandingRuleTest extends TestCase
{
    private const INDEX_BODY = '<!doctype html><title>kerghan fixture</title>';

    private string $staticRoot;

    public static function setUpBeforeClass(): void
    {
        Logger::setInstance(new NullLoggerInstance());
    }

    protected function setUp(): void
    {
        Configuration::reset();

        $this->staticRoot = sys_get_temp_dir() . '/kerghan_callback_test_' . bin2hex(random_bytes(6));
        mkdir($this->staticRoot . '/static', 0777, true);
        file_put_contents($this->staticRoot . '/static/index.html', self::INDEX_BODY);

        RuleLoader::load('frontend.php', ['staticRoot' => $this->staticRoot]);
    }

    protected function tearDown(): void
    {
        Configuration::reset();

        @unlink($this->staticRoot . '/static/index.html');
        @rmdir($this->staticRoot . '/static');
        @rmdir($this->staticRoot);
    }

    /**
     * @return array<string, array{0: string, 1: string}> `[path, query]`.
     */
    public static function callbackProvider(): array
    {
        return [
            'oauth app' => [
                '/integrations/oauth_app/callback',
                'code=abc123&state=xyz789',
            ],
            'github app' => [
                '/integrations/github_app/callback',
                'code=abc123&state=xyz789&installation_id=1&setup_action=install',
            ],
        ];
    }

    /**
     * The callback is served directly (the fixture `index.html`, not the
     * `/path -> /#/path` redirect) with the three protective headers.
     *
     * @dataProvider callbackProvider
     */
    public function testCallbackLandingCarriesProtectiveHeaders(string $path, string $query): void
    {
        $response = $this->get($path, $query);
        $headers = $this->emittedHeaders($response);

        $this->assertSame(200, $response->httpCode(), $path);
        $this->assertSame(self::INDEX_BODY, $response->body(), $path);
        $this->assertContains('Referrer-Policy: no-referrer', $headers, $path);
        $this->assertContains('Cache-Control: no-store', $headers, $path);
        $this->assertStringContainsString(
            "default-src 'self'",
            $this->headerValue($headers, 'Content-Security-Policy'),
            $path
        );
    }

    /**
     * A path that only shares the callback's prefix isn't served by the rule
     * (`exact` matcher): with only frontend.php loaded nothing else matches
     * it, so it gets neither the landing's headers nor its `index.html`.
     */
    public function testPathSharingThePrefixIsNotServedAsTheLanding(): void
    {
        $response = $this->get('/integrations/oauth_app/callback/extra', 'code=abc123&state=xyz789');
        $headers = $this->emittedHeaders($response);

        $this->assertNotContains('Referrer-Policy: no-referrer', $headers);
        $this->assertNotSame(self::INDEX_BODY, $response->body());
        $this->assertNotSame(200, $response->httpCode());
    }

    /**
     * Processes a GET request through the loaded rules, the way Tent's
     * `index.php` does.
     */
    private function get(string $path, string $query): Response
    {
        $request = new Request([
            'requestMethod' => 'GET',
            'requestPath' => $path,
            'query' => $query,
            'body' => '',
            'headers' => ['Host' => 'localhost:3000'],
            'uploadedFiles' => [],
            'postFields' => [],
        ]);

        return RequestProcessor::handleRequest($request);
    }

    /**
     * @param string[] $headers Emitted header lines.
     * @return string The value of the named header, or an empty string when absent.
     */
    private function headerValue(array $headers, string $name): string
    {
        foreach ($headers as $line) {
            if (stripos($line, $name . ':') === 0) {
                return trim(substr($line, strlen($name) + 1));
            }
        }

        return '';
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

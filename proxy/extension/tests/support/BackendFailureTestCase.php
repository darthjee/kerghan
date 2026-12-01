<?php

namespace Tent\Tests\Support;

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

/**
 * Shared setup for the end-to-end checks of what Kerghan's rules answer when
 * the backend fails: BackendDownTest (`502`) and BackendHungTest (`504`) for
 * the backend (`*.json`) rule (issue #617), and ProbeFallbackTest for the
 * probe rule (issue #613).
 *
 * Each test runs inside a scratch folder so the rule's relative './cache'
 * never touches the image's own working directory, and the request goes
 * through the same path as Tent's `index.php`: `RequestProcessor` picks the
 * rule and the `default_proxy` handler forwards it over real curl.
 */
abstract class BackendFailureTestCase extends TestCase
{
    private string $workDir;
    private string $previousDir;

    /**
     * @SuppressWarnings(PHPMD.StaticAccess) Logger::setInstance() is Tent's
     *     static logger registry; there is no instance to inject.
     */
    public static function setUpBeforeClass(): void
    {
        // Keep the handler's upstream debug lines out of the PHPUnit output.
        Logger::setInstance(new NullLoggerInstance());
    }

    /**
     * @SuppressWarnings(PHPMD.StaticAccess) Configuration::reset() is Tent's
     *     static rule registry; there is no instance to inject.
     */
    protected function setUp(): void
    {
        $this->previousDir = getcwd();
        $this->workDir = sys_get_temp_dir() . '/kerghan_proxy_test_' . bin2hex(random_bytes(6));
        mkdir($this->workDir);
        chdir($this->workDir);

        Configuration::reset();
    }

    /**
     * @SuppressWarnings(PHPMD.StaticAccess) Configuration::reset() is Tent's
     *     static rule registry; there is no instance to inject.
     */
    protected function tearDown(): void
    {
        Configuration::reset();
        chdir($this->previousDir);
        $this->removeDir($this->workDir);
    }

    /**
     * Processes a client request through the configured rules.
     *
     * @param string $method HTTP method.
     * @param string $path   Request path, without the query string.
     * @param string $query  Query string, without the leading `?` (none by default).
     * @param array<string, string> $headers Client headers, replacing the default
     *                                       `Host` and `Content-Type` (null keeps them).
     *
     * @SuppressWarnings(PHPMD.StaticAccess) RequestProcessor::handleRequest()
     *     is the static entry point Tent's own index.php uses.
     */
    protected function forward(string $method, string $path, string $query = '', ?array $headers = null): Response
    {
        $request = new Request([
            'requestMethod' => $method,
            'requestPath' => $path,
            'query' => $query,
            'body' => in_array($method, ['GET', 'HEAD'], true) ? '' : '{}',
            'headers' => $headers ?? [
                'Host' => 'localhost:3000',
                'Content-Type' => 'application/json',
            ],
            'uploadedFiles' => [],
            'postFields' => [],
        ]);

        return RequestProcessor::handleRequest($request);
    }

    /**
     * @return int The number of files under the cache folder (0 when it doesn't exist).
     */
    protected function cachedFileCount(string $cacheFolder): int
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

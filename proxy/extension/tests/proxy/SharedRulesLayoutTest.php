<?php

namespace Tent\Tests\Proxy;

use PHPUnit\Framework\TestCase;
use Tent\Tests\Support\RuleLoader;

/**
 * Guards the repository layout that keeps a single copy of each shared rule
 * file, in proxy/prod_configuration/rules/ (issue #630): no copy may come
 * back in another configuration tree, and the wiring that makes dev and the
 * standalone image use the canonical files may not be dropped. It also guards
 * the files that keep Tent's first-run setup wizard closed (issue #784).
 *
 * The files are read under `$KERGHAN_REPO_ROOT` (default `/kerghan`). The
 * checks are deliberately text matches: docker-compose.yml and the Dockerfile
 * are not PHP the test can load, and configure.php would need the whole Tent
 * runtime. No rule is built and no network call is made.
 *
 * Run via docker-compose:
 *   docker-compose run proxy_tests
 *
 * @SuppressWarnings(PHPMD.StaticAccess) RuleLoader is a static helper.
 */
class SharedRulesLayoutTest extends TestCase
{
    private const CANONICAL_RULES = [
        'backend.php',
        'frontend.php',
        'probes.php',
        'recovery_email.php',
        'redirects.php',
    ];

    private const STANDALONE_CONFIGURATION = 'standalone/vault/tent/configuration';

    private const DOCKERFILE = 'dockerfiles/kerghan_standalone/Dockerfile';

    private const COMPOSE_MOUNT = './proxy/prod_configuration/rules:/var/www/html/shared_rules:ro';

    private const VAULT_COPY = 'COPY standalone/vault/ /vault/';

    private const RULES_COPY = 'COPY proxy/prod_configuration/rules/ /vault/tent/configuration/rules/';

    /**
     * The canonical rule files exist.
     */
    public function testCanonicalRuleFilesExist(): void
    {
        foreach (self::CANONICAL_RULES as $rule) {
            $this->assertFileExists(
                RuleLoader::path($rule),
                "restore proxy/prod_configuration/rules/$rule: it is the single source of the rule"
            );
        }
    }

    /**
     * Each tree ships its configure.php: without it (and configuration.json
     * and .configured), Tent opens its unauthenticated setup wizard.
     *
     * @dataProvider configurationTreeProvider
     */
    public function testConfigurationTreeHasItsConfigureFile(string $tree): void
    {
        $this->assertFileExists(
            $this->path("$tree/configure.php"),
            "restore $tree/configure.php: without it Tent may open its setup wizard"
        );
    }

    /**
     * @return array<string, array{0: string}> `[configuration tree path]`.
     */
    public static function configurationTreeProvider(): array
    {
        return [
            'dev' => ['proxy/dev_configuration'],
            'prod' => ['proxy/prod_configuration'],
            'standalone' => [self::STANDALONE_CONFIGURATION],
        ];
    }

    /**
     * Prod and standalone commit the setup marker, so the wizard stays closed
     * even if configure.php goes missing. Dev's marker is written by Tent at
     * runtime and is git-ignored, so it is not checked.
     *
     * @dataProvider committedMarkerProvider
     */
    public function testConfigurationTreeHasTheCommittedSetupMarker(string $tree): void
    {
        $this->assertFileExists(
            $this->path("$tree/.configured"),
            "restore $tree/.configured: it keeps Tent's setup wizard closed"
        );
    }

    /**
     * @return array<string, array{0: string}> `[configuration tree path]`.
     */
    public static function committedMarkerProvider(): array
    {
        return [
            'prod' => ['proxy/prod_configuration'],
            'standalone' => [self::STANDALONE_CONFIGURATION],
        ];
    }

    /**
     * The standalone tree carries no rules/ folder: the image copies the
     * canonical one in at build time.
     */
    public function testStandaloneTreeHasNoRulesFolder(): void
    {
        // Without this, a missing mount would make the next check pass.
        $this->assertFileExists(
            $this->path(self::STANDALONE_CONFIGURATION . '/configure.php'),
            'make the standalone configuration tree available under $KERGHAN_REPO_ROOT'
        );
        $this->assertDirectoryDoesNotExist(
            $this->path(self::STANDALONE_CONFIGURATION . '/rules'),
            'delete ' . self::STANDALONE_CONFIGURATION . '/rules/ and edit proxy/prod_configuration/rules/ '
                . 'instead: the standalone image copies it in at build time'
        );
    }

    /**
     * The dev tree only keeps its own frontend rule.
     */
    public function testDevTreeOnlyHasItsOwnFrontendRule(): void
    {
        $folder = $this->path('proxy/dev_configuration/rules');
        $this->assertDirectoryExists($folder, 'restore proxy/dev_configuration/rules/frontend.php');

        $this->assertSame(
            ['frontend.php'],
            array_values(array_diff(scandir($folder), ['.', '..'])),
            'proxy/dev_configuration/rules/ may only hold frontend.php: edit the shared file in '
                . 'proxy/prod_configuration/rules/ instead of adding a copy'
        );
    }

    /**
     * Dev loads its frontend rule, then the shared rules, with probes and
     * recovery_email before backend and redirects last.
     */
    public function testDevConfigurationLoadsTheSharedRulesInOrder(): void
    {
        $this->assertContainsInOrder(
            'proxy/dev_configuration/configure.php',
            [
                "require_once __DIR__ . '/rules/frontend.php'",
                "require_once __DIR__ . '/../shared_rules/probes.php'",
                "require_once __DIR__ . '/../shared_rules/recovery_email.php'",
                "require_once __DIR__ . '/../shared_rules/backend.php'",
                "require_once __DIR__ . '/../shared_rules/redirects.php'",
            ]
        );
    }

    /**
     * Prod and standalone load the rules from rules/, in the same order.
     *
     * @dataProvider configurationProvider
     */
    public function testConfigurationLoadsTheRulesInOrder(string $configuration): void
    {
        $this->assertContainsInOrder(
            $configuration,
            [
                "require_once __DIR__ . '/rules/frontend.php'",
                "require_once __DIR__ . '/rules/probes.php'",
                "require_once __DIR__ . '/rules/recovery_email.php'",
                "require_once __DIR__ . '/rules/backend.php'",
                "require_once __DIR__ . '/rules/redirects.php'",
            ]
        );
    }

    /**
     * @return array<string, array{0: string}> `[configure.php path]`.
     */
    public static function configurationProvider(): array
    {
        return [
            'prod' => ['proxy/prod_configuration/configure.php'],
            'standalone' => [self::STANDALONE_CONFIGURATION . '/configure.php'],
        ];
    }

    /**
     * docker-compose mounts the canonical rules where dev's configure.php
     * reads them.
     */
    public function testComposeMountsTheSharedRules(): void
    {
        $this->assertMatchesRegularExpression(
            '/^\s*-\s+' . preg_quote(self::COMPOSE_MOUNT, '/') . '\s*$/m',
            $this->contents('docker-compose.yml'),
            'mount ' . self::COMPOSE_MOUNT . ' on kerghan_proxy in docker-compose.yml'
        );
    }

    /**
     * The standalone image copies the canonical rules in, after the vault tree.
     */
    public function testStandaloneImageCopiesTheSharedRules(): void
    {
        $this->assertContainsInOrder(self::DOCKERFILE, [self::VAULT_COPY, self::RULES_COPY]);
    }

    /**
     * Asserts each line starts a line of the file, in the given order. A
     * commented-out line doesn't count.
     *
     * @param string   $file  A path relative to the repository root.
     * @param string[] $lines The expected line beginnings.
     */
    private function assertContainsInOrder(string $file, array $lines): void
    {
        $contents = $this->contents($file);
        $offset = 0;

        foreach ($lines as $line) {
            $found = preg_match(
                '/^[ \t]*' . preg_quote($line, '/') . '/m',
                $contents,
                $matches,
                PREG_OFFSET_CAPTURE,
                $offset
            );

            $this->assertSame(
                1,
                $found,
                "$file must contain, in this order: " . implode(' | ', $lines) . " (missing or misplaced: $line)"
            );

            $offset = $matches[0][1] + strlen($matches[0][0]);
        }
    }

    private function contents(string $file): string
    {
        $path = $this->path($file);
        $this->assertFileExists($path, "make $file available under \$KERGHAN_REPO_ROOT");

        return file_get_contents($path);
    }

    /**
     * @param string $relative A path relative to the repository root.
     */
    private function path(string $relative): string
    {
        return RuleLoader::root() . '/' . $relative;
    }
}

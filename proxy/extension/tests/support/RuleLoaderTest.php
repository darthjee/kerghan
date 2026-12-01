<?php

namespace Tent\Tests\Support;

use ArrayObject;
use ErrorException;
use InvalidArgumentException;
use PHPUnit\Framework\TestCase;
use RuntimeException;

/**
 * Unit tests for RuleLoader, the helper every test loading a real rule file
 * goes through (issue #619). The rule files here are fixtures under
 * tests/fixtures/rules/ that record their runs on an ArrayObject instead of
 * building Tent rules.
 *
 * Run via docker-compose:
 *   docker-compose run proxy_tests
 *
 * @SuppressWarnings(PHPMD.StaticAccess) RuleLoader is a static helper.
 */
class RuleLoaderTest extends TestCase
{
    private const FIXTURES = __DIR__ . '/../fixtures/rules';

    /**
     * @var string|false The KERGHAN_REPO_ROOT value before the test.
     */
    private string|false $previousRoot;

    protected function setUp(): void
    {
        $this->previousRoot = getenv('KERGHAN_REPO_ROOT');
    }

    protected function tearDown(): void
    {
        putenv($this->previousRoot === false ? 'KERGHAN_REPO_ROOT' : 'KERGHAN_REPO_ROOT=' . $this->previousRoot);
    }

    public function testTreeProviderNamesEachDataSetAfterItsTree(): void
    {
        $this->assertSame(
            ['dev' => ['dev'], 'prod' => ['prod'], 'standalone' => ['standalone']],
            RuleLoader::treeProvider()
        );
    }

    public function testWithTreesCrossesCasesWithEveryTree(): void
    {
        $this->assertSame(
            [
                'dev / a' => ['dev', 'GET', 1],
                'dev / b' => ['dev', 'POST', 2],
                'prod / a' => ['prod', 'GET', 1],
                'prod / b' => ['prod', 'POST', 2],
                'standalone / a' => ['standalone', 'GET', 1],
                'standalone / b' => ['standalone', 'POST', 2],
            ],
            RuleLoader::withTrees(['a' => ['GET', 1], 'b' => ['POST', 2]])
        );
    }

    public function testPathResolvesUnderTheRepositoryRoot(): void
    {
        putenv('KERGHAN_REPO_ROOT=/some/root/');

        $this->assertSame(
            '/some/root/standalone/vault/tent/configuration/rules/backend.php',
            RuleLoader::path('standalone', 'backend.php')
        );
    }

    public function testPathDefaultsToTheKerghanMount(): void
    {
        putenv('KERGHAN_REPO_ROOT');

        $this->assertSame('/kerghan/proxy/dev_configuration/rules/probes.php', RuleLoader::path('dev', 'probes.php'));
    }

    public function testUnknownTreeThrows(): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('unknown tree staging');

        RuleLoader::path('staging', 'backend.php');
    }

    /**
     * @return array<string, array{0: string}> `[rule]`.
     */
    public static function invalidRuleProvider(): array
    {
        return [
            'slash' => ['../rules/backend.php'],
            'nested path' => ['sub/backend.php'],
            'dot dot' => ['..backend.php'],
            'empty' => [''],
        ];
    }

    /**
     * @dataProvider invalidRuleProvider
     */
    public function testRuleThatIsNotABareFileNameThrows(string $rule): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('invalid rule file name');

        RuleLoader::path('dev', $rule);
    }

    public function testLoadingAMissingFileFailsWithAMissingRuleMessage(): void
    {
        putenv('KERGHAN_REPO_ROOT=' . sys_get_temp_dir() . '/kerghan_rule_loader_missing_' . bin2hex(random_bytes(6)));

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('missing rule backend.php for the prod tree');

        RuleLoader::load('prod', 'backend.php', []);
    }

    public function testLoadRequiresTheTreeRuleFile(): void
    {
        $root = sys_get_temp_dir() . '/kerghan_rule_loader_' . bin2hex(random_bytes(6));
        mkdir($root . '/proxy/dev_configuration/rules', 0777, true);
        copy(self::FIXTURES . '/counter.php', $root . '/proxy/dev_configuration/rules/counter.php');
        putenv('KERGHAN_REPO_ROOT=' . $root);
        $counter = new ArrayObject();

        try {
            RuleLoader::load('dev', 'counter.php', ['counter' => $counter]);
        } finally {
            unlink($root . '/proxy/dev_configuration/rules/counter.php');
            rmdir($root . '/proxy/dev_configuration/rules');
            rmdir($root . '/proxy/dev_configuration');
            rmdir($root . '/proxy');
            rmdir($root);
        }

        $this->assertCount(1, $counter);
    }

    public function testLoadingTheSameFileTwiceRunsItTwice(): void
    {
        $counter = new ArrayObject();

        RuleLoader::requireFile(self::FIXTURES . '/counter.php', ['counter' => $counter]);
        RuleLoader::requireFile(self::FIXTURES . '/counter.php', ['counter' => $counter]);

        $this->assertCount(2, $counter);
    }

    public function testReadingAnUndeclaredGlobalThrowsAndRestoresTheHandler(): void
    {
        $sentinel = static fn (): bool => false;
        set_error_handler($sentinel);

        try {
            $thrown = null;

            try {
                RuleLoader::requireFile(self::FIXTURES . '/undeclared_global.php', ['counter' => new ArrayObject()]);
            } catch (ErrorException $exception) {
                $thrown = $exception;
            }

            $this->assertInstanceOf(ErrorException::class, $thrown);
            $this->assertStringContainsString('undeclaredGlobal', $thrown->getMessage());
            $this->assertSame($sentinel, $this->currentErrorHandler());
        } finally {
            restore_error_handler();
        }
    }

    public function testRuleThatThrowsStillRestoresTheHandler(): void
    {
        $sentinel = static fn (): bool => false;
        set_error_handler($sentinel);

        try {
            $thrown = null;

            try {
                RuleLoader::requireFile(self::FIXTURES . '/throwing.php', []);
            } catch (RuntimeException $exception) {
                $thrown = $exception;
            }

            $this->assertInstanceOf(RuntimeException::class, $thrown);
            $this->assertSame('fixture rule failed', $thrown->getMessage());
            $this->assertSame($sentinel, $this->currentErrorHandler());
        } finally {
            restore_error_handler();
        }
    }

    public function testGlobalCollidingWithTheLoaderVariablesThrows(): void
    {
        $counter = new ArrayObject();

        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('collide');

        try {
            RuleLoader::requireFile(
                self::FIXTURES . '/counter.php',
                ['counter' => $counter, '__rulePath' => self::FIXTURES . '/throwing.php']
            );
        } finally {
            $this->assertCount(0, $counter);
        }
    }

    public function testWarningFromAnotherFileIsNotConverted(): void
    {
        $warnings = [];
        set_error_handler(static function (int $errno, string $errstr, string $errfile) use (&$warnings): bool {
            $warnings[] = [$errno, $errstr, basename($errfile)];

            return true;
        });

        try {
            $counter = new ArrayObject();
            RuleLoader::requireFile(self::FIXTURES . '/foreign_warning.php', ['counter' => $counter]);
        } finally {
            restore_error_handler();
        }

        $this->assertCount(1, $counter);
        $this->assertSame([[E_USER_WARNING, 'warning from a helper file', 'warning_helper.php']], $warnings);
    }

    /**
     * @return callable|null The error handler currently installed.
     */
    private function currentErrorHandler(): ?callable
    {
        $current = set_error_handler(static fn (): bool => false);
        restore_error_handler();

        return $current;
    }
}

<?php

namespace Tent\Tests\Support;

use ErrorException;
use InvalidArgumentException;
use RuntimeException;

/**
 * Loads Kerghan's real rule files (rules/backend.php, rules/probes.php), so
 * the end-to-end tests exercise the rules that actually ship instead of a
 * mirror (issues #613 and #619).
 *
 * There is a single canonical copy of each shared rule, in
 * proxy/prod_configuration/rules/ (issue #630): prod loads it directly, dev
 * through a mount, and the standalone image copies it in at build time. It is
 * read under `$KERGHAN_REPO_ROOT` (default `/kerghan`, where docker-compose's
 * proxy_tests mounts it read-only; CircleCI points it at the checkout).
 *
 * Contract for the rule files it loads:
 * - a rule file reads only the globals its docblock documents; reading any
 *   other one is an "undefined variable" warning, which the loader turns
 *   into an exception, so the test fails instead of building the rule with
 *   `null`;
 * - a rule file only calls `Configuration::buildRule()` (`use` imports are
 *   fine): no functions, classes or constants, because it is loaded with
 *   `require`, never `require_once`, once per test case.
 *
 * The loader never calls `Configuration::reset()`: each test resets the
 * configuration in its own setUp/tearDown.
 *
 * Usage:
 *   RuleLoader::load('backend.php', ['backendHost' => $url, 'cacheFolder' => './cache']);
 */
class RuleLoader
{
    private const RULES_FOLDER = 'proxy/prod_configuration/rules';

    private const CONVERTED_ERRORS = [E_WARNING, E_NOTICE, E_USER_WARNING, E_USER_NOTICE];

    /**
     * @param string $rule A bare file name under the canonical rules/ folder, e.g. `backend.php`.
     * @return string The rule file's path (whether it exists or not).
     * @throws InvalidArgumentException On a rule that isn't a bare file name.
     */
    public static function path(string $rule): string
    {
        if ($rule === '' || str_contains($rule, '/') || str_contains($rule, '..')) {
            throw new InvalidArgumentException("invalid rule file name $rule");
        }

        return self::root() . '/' . self::RULES_FOLDER . '/' . $rule;
    }

    /**
     * @return string The repository root the files are read under: `$KERGHAN_REPO_ROOT`,
     *     or `/kerghan`, without a trailing slash.
     */
    public static function root(): string
    {
        return rtrim(getenv('KERGHAN_REPO_ROOT') ?: '/kerghan', '/');
    }

    /**
     * Registers a real rule file with Tent's configuration.
     *
     * @param string               $rule    A bare file name, e.g. `backend.php`.
     * @param array<string, mixed> $globals Exactly the globals the rule reads.
     * @throws RuntimeException When the file is missing.
     *
     * @SuppressWarnings(PHPMD.StaticAccess) Static helper shared by test classes
     *     with different parents; there is no instance to inject.
     */
    public static function load(string $rule, array $globals): void
    {
        $path = self::path($rule);

        if (!is_file($path)) {
            throw new RuntimeException("missing rule $rule ($path)");
        }

        self::requireFile($path, $globals);
    }

    /**
     * Requires a rule file with exactly the given globals in scope.
     *
     * Warnings and notices raised by the file itself (such as reading an
     * undeclared global) become an ErrorException; any other error goes to
     * the previous error handler unchanged. The previous handler is restored
     * afterwards, even when the file throws.
     *
     * @param string               $path    The rule file.
     * @param array<string, mixed> $globals Variables extracted into the file's scope.
     * @throws ErrorException On a warning or notice raised by the file itself.
     * @throws InvalidArgumentException When a global would collide with the loader's own variables.
     */
    public static function requireFile(string $path, array $globals): void
    {
        $ruleFiles = array_unique(array_filter([$path, realpath($path)]));
        $previous = null;

        $previous = set_error_handler(
            static function (
                int $errno,
                string $errstr,
                string $errfile = '',
                int $errline = 0
            ) use (
                $ruleFiles,
                &$previous
            ): bool {
                if (in_array($errfile, $ruleFiles, true) && in_array($errno, self::CONVERTED_ERRORS, true)) {
                    throw new ErrorException($errstr, 0, $errno, $errfile, $errline);
                }

                if ($previous !== null) {
                    return (bool) $previous($errno, $errstr, $errfile, $errline);
                }

                return false;
            }
        );

        try {
            (static function (string $__rulePath, array $__ruleGlobals): void {
                if (extract($__ruleGlobals, EXTR_SKIP) !== count($__ruleGlobals)) {
                    throw new InvalidArgumentException(
                        'rule globals collide with the loader variables: '
                        . implode(', ', array_keys($__ruleGlobals))
                    );
                }

                require $__rulePath;
            })($path, $globals);
        } finally {
            restore_error_handler();
        }
    }
}

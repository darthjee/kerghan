<?php

namespace Tent\Tests\Support;

use Tent\Configuration;

/**
 * Single test mirror of Kerghan's backend (`*.json`) rule.
 *
 * Mirrors proxy/dev_configuration/rules/backend.php, its prod twin and
 * standalone/vault/tent/configuration/rules/backend.php, with the upstream
 * host and cache folder supplied by the test. The configuration folders
 * aren't mounted into proxy_tests, so none of those files is loaded here:
 * keep them in sync.
 *
 * Usage: `(new BackendRuleFactory())->build($host, './cache');`
 */
class BackendRuleFactory
{
    /**
     * Registers the backend rule with Tent's configuration.
     *
     * @param string $backendHost Upstream base URL (the real rule uses the backend).
     * @param string $cacheFolder Cache folder for the cache middlewares.
     * @param int    $timeout     Total request timeout in seconds; the real rule uses 10.
     *                            Tests lower it to exercise the 504 path quickly.
     *
     * @SuppressWarnings(PHPMD.StaticAccess) Configuration::buildRule() is
     *     Tent's static rule-registration API; there is no instance to inject.
     */
    public function build(string $backendHost, string $cacheFolder, int $timeout = 10): void
    {
        Configuration::buildRule([
            'handler' => [
                'type' => 'default_proxy',
                'host' => $backendHost,
                'skip_cache_header' => 'X-Skip-Cache',
                'connect_timeout' => 2,
                'timeout' => $timeout
            ],
            'matchers' => [
                ['uri' => '.json', 'type' => 'ends_with']
            ],
            'prependMiddlewares' => [
                [
                    'class' => 'Tent\\Middlewares\\CanonicalHostHeaderMiddleware'
                ],
                [
                    'class' => 'Tent\\Middlewares\\SetClientIpMiddleware'
                ]
            ],
            'middlewares' => [
                [
                    'class'    => 'Tent\\Middlewares\\CacheCleanupMiddleware',
                    'location' => $cacheFolder,
                    'clear'    => ['collection', 'entity']
                ],
                [
                    'class' => 'Tent\\Middlewares\\CacheStalenessMiddleware',
                    'location' => $cacheFolder,
                    'host' => $backendHost,
                    'maxAgeSeconds' => 10
                ]
            ]
        ]);
    }
}

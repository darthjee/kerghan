<?php

/**
 * Backend routing rules.
 * Forwards all .json requests to the NestJS backend.
 *
 * This rule is the opt-out API cache: every 2xx .json response is
 * shared-cached by Tent unless it carries the X-Skip-Cache header.
 * Routes opt out through the backend's @CachePolicy() decorator, which
 * sets X-Skip-Cache for user-scoped/never classes and for any method
 * other than GET/HEAD.
 *
 * CacheStalenessMiddleware's maxAgeSeconds must stay in sync with the
 * backend's PUBLIC_MAX_AGE_SECONDS (backend/src/core/cache-class.ts);
 * change both together.
 *
 * CanonicalHostHeaderMiddleware must stay in prependMiddlewares: it has to
 * run before default_proxy renames the client's Host header, which Tent
 * matches case-sensitively.
 *
 * SetClientIpMiddleware must stay in prependMiddlewares too: a cache hit ends
 * the request chain at default_proxy's built-in cache, and the cache refresh
 * replays the request as it stood there. Under middlewares, the refresh would
 * send the client's own X-Forwarded-For to the backend.
 *
 * connect_timeout (2s) and timeout (10s) are set explicitly instead of
 * Tent's 5s/30s defaults: each request holds one Apache/PHP worker until the
 * backend answers, and the pool is shared with the static frontend, so a hung
 * backend must not tie workers up for long. Tent answers an empty 502 when the
 * backend is unreachable and an empty 504 when it times out.
 *
 * This file reads only $backendHost and $cacheFolder (both required, set by
 * locals.php), plus the optional $backendTimeout (default 10). $backendTimeout
 * is test-only: never set it in locals.php. Only call Configuration::buildRule()
 * here (no functions, classes or constants), so the tests can load this file
 * on its own, more than once.
 *
 * The three copies of this file must stay byte-identical:
 * proxy/dev_configuration/rules/backend.php,
 * proxy/prod_configuration/rules/backend.php and
 * standalone/vault/tent/configuration/rules/backend.php. BackendRuleTest
 * asserts it.
 *
 * Full strategy: docs/agents/architecture/caching.md
 */

use Tent\Configuration;

Configuration::buildRule([
    'handler' => [
        'type' => 'default_proxy',
        'host' => $backendHost,
        'skip_cache_header' => 'X-Skip-Cache',
        'connect_timeout' => 2,
        'timeout' => $backendTimeout ?? 10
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

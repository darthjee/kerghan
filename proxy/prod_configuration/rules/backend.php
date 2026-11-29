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
 * Full strategy: docs/agents/architecture/caching.md
 */

use Tent\Configuration;
use Tent\Models\Rule;
use Tent\Handlers\ProxyRequestHandler;
use Tent\Models\Server;
use Tent\Models\RequestMatcher;

Configuration::buildRule([
    'handler' => [
        'type' => 'default_proxy',
        'host' => $backendHost,
        'skip_cache_header' => 'X-Skip-Cache'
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

<?php

/**
 * Recovery email routing rule (#771).
 * Gives the admin "send recovery email" route, and only it, a longer timeout
 * than the backend rule.
 *
 * POST /admin/users/<id>/send-recovery-email.json waits for the email to be
 * sent, and the backend may hold it for up to 45s (the bound of a pidgey
 * send). timeout (55s) must stay strictly above that bound, so the backend
 * answers before Tent gives up. Change both together. The route is admin-only,
 * so the extra worker time is negligible; every other route keeps the backend
 * rule's 10s.
 *
 * This rule must be required before rules/backend.php: that rule matches
 * every *.json, so a rule loaded after it never sees the route.
 *
 * There are no cache middlewares: the backend answers with X-Skip-Cache.
 *
 * CanonicalHostHeaderMiddleware and SetClientIpMiddleware stay in
 * prependMiddlewares, in that order, for the reasons given in
 * rules/backend.php.
 *
 * This file reads only $backendHost ($backendTimeout does not apply here).
 * Only call Configuration::buildRule() here (no functions, classes or
 * constants), so the tests can load this file on its own, more than once.
 *
 * This file is the single source of the rule (#630): prod loads it directly,
 * dev loads it through the shared_rules mount, and the standalone image
 * copies it in at build time. SharedRulesLayoutTest fails if a copy comes back.
 */

use Tent\Configuration;

Configuration::buildRule([
    'handler' => [
        'type' => 'default_proxy',
        'host' => $backendHost,
        'skip_cache_header' => 'X-Skip-Cache',
        'connect_timeout' => 2,
        'timeout' => 55            // must stay > the backend's 45s send bound
    ],
    'matchers' => [
        [
            'method' => 'POST',
            'type' => 'regex',
            'pattern' => '#^/admin/users/\d+/send-recovery-email\.json$#'
        ]
    ],
    'prependMiddlewares' => [
        ['class' => 'Tent\\Middlewares\\CanonicalHostHeaderMiddleware'],
        ['class' => 'Tent\\Middlewares\\SetClientIpMiddleware']
    ]
]);

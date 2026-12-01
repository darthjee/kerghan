<?php

/**
 * Probe routing rules: /health.json and /ready.json (#613).
 * Proxies GET and HEAD on the two probes to the backend with short timeouts
 * and no cache, and keeps the Kerghan identity marker when the backend is
 * down.
 *
 * This rule must be required before rules/backend.php: that rule matches
 * every *.json, so a rule loaded after it never sees the probes.
 *
 * Only GET and HEAD match. Any other method on a probe path falls through
 * to rules/backend.php, as before. Tent 1.4.0 cannot forward HEAD (its curl
 * client throws, and Tent answers 500), as was already the case under
 * rules/backend.php; ProbeFallbackTest flags the Tent release that adds it.
 *
 * Probes are never cached: there are no cache middlewares, and the handler
 * sets cache => false because default_proxy caches 2xx responses by default.
 *
 * CanonicalHostHeaderMiddleware and SetClientIpMiddleware stay in
 * prependMiddlewares, in that order, as in rules/backend.php: the first must
 * run before default_proxy renames the client's Host header, and the second
 * keeps the client's own X-Forwarded-For out of any cache refresh replay
 * should this rule ever be cached (docs/agents/architecture/security.md).
 *
 * ProbeFallbackMiddleware rewrites Tent's empty 502 (backend unreachable)
 * and 504 (backend timed out) into a fixed body carrying the Kerghan marker
 * ("app":"kerghan", "status":"down"), so `kerghan diagnose` can tell
 * "Kerghan, backend down" from another service answering the port.
 *
 * connect_timeout is 1s and timeout is 2s. timeout must stay strictly below
 * the --max-time (3s) of probe_http in standalone/bin/kerghan, so a hung
 * backend gets Tent's 504 and the marker before curl gives up. Change both
 * together.
 *
 * This file reads no global other than $backendHost, so ProbeFallbackTest
 * can load it on its own.
 *
 * The three copies of this file must stay byte-identical:
 * proxy/dev_configuration/rules/probes.php,
 * proxy/prod_configuration/rules/probes.php and
 * standalone/vault/tent/configuration/rules/probes.php. ProbeFallbackTest
 * asserts it.
 */

use Tent\Configuration;

Configuration::buildRule([
    'handler' => [
        'type' => 'default_proxy',
        'host' => $backendHost,
        'cache' => false,          // default_proxy caches 2xx in ./cache by default
        'connect_timeout' => 1,
        'timeout' => 2             // must stay < diagnose's probe_http --max-time (3)
    ],
    'matchers' => [
        ['method' => 'GET',  'uri' => '/health.json', 'type' => 'exact'],
        ['method' => 'HEAD', 'uri' => '/health.json', 'type' => 'exact'],
        ['method' => 'GET',  'uri' => '/ready.json',  'type' => 'exact'],
        ['method' => 'HEAD', 'uri' => '/ready.json',  'type' => 'exact']
    ],
    'prependMiddlewares' => [
        ['class' => 'Tent\\Middlewares\\CanonicalHostHeaderMiddleware'],
        ['class' => 'Tent\\Middlewares\\SetClientIpMiddleware']
    ],
    'middlewares' => [
        ['class' => 'Tent\\Middlewares\\ProbeFallbackMiddleware']
    ]
]);

<?php

/**
 * Router script for the stub upstream started by StubUpstreamServer
 * (`php -S 127.0.0.1:<port> probe_router.php`), used by ProbeFallbackTest.
 *
 * Mimics the backend's probes (/health.json, /ready.json). The probe paths
 * are fixed, so the behaviour comes from the `stub=` query parameter instead
 * of the path (the default, with no `stub=`, is `ok`):
 *
 * - `ok`: `200` with a healthy body;
 * - `not_ready`: `503` with a not-ready body;
 * - `not_found`: `404`;
 * - `crash`: `500 {"statusCode":500}`;
 * - `hang`: sleeps 4 seconds, then `200`.
 *
 * Every answer carries a `Set-Cookie` and an `X-Powered-By` header, so a
 * header leaking through a rewrite would show. `php -S` is single-threaded:
 * give each `hang` request its own server.
 */

$stub = (string) ($_GET['stub'] ?? 'ok');

$routes = [
    'ok' => [200, '{"app":"kerghan","status":"ok","version":"0.0.0"}'],
    'not_ready' => [
        503,
        '{"app":"kerghan","status":"error","checks":{"database":"error","workers":"ok"}}',
    ],
    'not_found' => [404, '{"statusCode":404}'],
    'crash' => [500, '{"statusCode":500}'],
    'hang' => [200, '{"app":"kerghan","status":"ok","version":"0.0.0"}'],
];

if ($stub === 'hang') {
    sleep(4);
}

[$status, $body] = $routes[$stub] ?? $routes['ok'];

http_response_code($status);
header('Content-Type: application/json');
header('Set-Cookie: stub_session=leak; Path=/; HttpOnly');
header('X-Powered-By: StubUpstream');

echo $body;

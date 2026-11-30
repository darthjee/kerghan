<?php

/**
 * Router script for the stub upstream started by StubUpstreamServer
 * (`php -S 127.0.0.1:<port> echo_headers_router.php`).
 *
 * Echoes the request headers the upstream received, as JSON, so proxy tests
 * can assert on what Tent actually forwards:
 *
 * - `headers`: the headers by the name they arrived with (`getallheaders()`).
 * - `forwardedFor`: `$_SERVER['HTTP_X_FORWARDED_FOR']`, where PHP's built-in
 *   server joins repeated `X-Forwarded-For` lines (whatever their casing)
 *   with `, `, so an extra line can't hide behind another one.
 * - `host`: `$_SERVER['HTTP_HOST']`, which joins repeated `Host` lines the
 *   same way.
 *
 * Every response carries `X-Skip-Cache`, except for `/public.json`, which
 * Tent therefore caches, so tests can see what a cache refresh sends.
 */

header('Content-Type: application/json');

if (parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) !== '/public.json') {
    header('X-Skip-Cache: 1');
}

echo json_encode([
    'headers' => getallheaders(),
    'forwardedFor' => $_SERVER['HTTP_X_FORWARDED_FOR'] ?? null,
    'host' => $_SERVER['HTTP_HOST'] ?? null,
]);

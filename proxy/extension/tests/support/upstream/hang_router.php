<?php

/**
 * Router script for the stub upstream started by StubUpstreamServer
 * (`php -S 127.0.0.1:<port> hang_router.php`).
 *
 * Simulates a slow or hung backend: a request to `/hang/<ms>.json` sleeps
 * for `<ms>` milliseconds before answering `200` with a small JSON body; any
 * other path sleeps for 3 seconds. `php -S` is single-threaded, so a sleeping
 * request blocks every later one: give each hung request its own server.
 */

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
$delayMs = preg_match('#^/hang/(\d+)\.json$#', (string) $path, $match) === 1 ? (int) $match[1] : 3000;

usleep($delayMs * 1000);

header('Content-Type: application/json');

echo json_encode(['sleptMs' => $delayMs]);

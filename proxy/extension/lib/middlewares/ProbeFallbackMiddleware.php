<?php

namespace Tent\Middlewares;

use Tent\Models\Response;

/**
 * Rewrites Tent's empty `502`/`504` on a probe path (`/health.json`,
 * `/ready.json`) into a fixed JSON body carrying the Kerghan identity marker
 * (`"app":"kerghan"`) and `"status":"down"`.
 *
 * ## Why this exists
 *
 * `kerghan diagnose` tells "this is Kerghan, but its backend is down" apart
 * from "something else answers on this port" by looking for `app: "kerghan"`
 * on the probes (#609, #613). When the backend is unreachable or hung, Tent
 * answers an empty `502`/`504` itself, which would drop that marker. This
 * middleware puts it back, so diagnose can report "Kerghan, backend down".
 *
 * ## Why not `SetResponseHeadersMiddleware`?
 *
 * That middleware only sets headers: it cannot set a body, and it keeps every
 * header it was not told about. Here the upstream headers (if any) must all be
 * dropped and replaced with exactly `Content-Type`, `Cache-Control: no-store`
 * and a matching `Content-Length`.
 *
 * ## Tent's own `502`/`504` versus an upstream one
 *
 * They are not told apart: Tent adds no marker to its own failure responses,
 * and the Kerghan backend never answers `502`/`504` on the probes, so on a
 * probe path either status means the backend could not be reached in time.
 *
 * ## What is not rewritten
 *
 * Every other status passes through untouched. A `500` in particular is
 * deliberately left alone: it comes from the backend itself, which is up.
 * Non-probe paths are never touched either.
 *
 * The body is never built from request input (URI, query or headers), and
 * this middleware logs nothing. It is not configurable.
 *
 * ## Usage in configuration
 *
 * ```php
 * Configuration::buildRule([
 *     'handler' => [...],
 *     'matchers' => [...],
 *     'middlewares' => [
 *         ['class' => 'Tent\\Middlewares\\ProbeFallbackMiddleware']
 *     ]
 * ]);
 * ```
 */
class ProbeFallbackMiddleware extends Middleware
{
    /**
     * Pinned body returned on `/health.json` when the backend is down.
     */
    public const HEALTH_BODY = '{"app":"kerghan","status":"down"}';

    /**
     * Pinned body returned on `/ready.json` when the backend is down.
     */
    public const READY_BODY =
        '{"app":"kerghan","status":"down","checks":{"database":"unknown","workers":"unknown"}}';

    /**
     * Probe path => pinned body.
     */
    public const BODIES = [
        '/health.json' => self::HEALTH_BODY,
        '/ready.json' => self::READY_BODY,
    ];

    /**
     * Statuses rewritten into the pinned body.
     */
    private const FALLBACK_STATUSES = [502, 504];

    /**
     * Builds a ProbeFallbackMiddleware instance. Attributes are ignored.
     *
     * @param array $attributes Ignored.
     * @return ProbeFallbackMiddleware The constructed middleware instance.
     *
     * @SuppressWarnings(PHPMD.UnusedFormalParameter) The signature is the
     *     Tent middleware factory contract; this middleware has no options.
     */
    public static function build(array $attributes): ProbeFallbackMiddleware
    {
        return new self();
    }

    /**
     * Replaces the body and all headers of a `502`/`504` on a probe path with
     * the pinned body and exactly three headers. Anything else is returned
     * unchanged.
     *
     * @param Response $response The response to process.
     * @return Response The (possibly rewritten) response.
     */
    public function processResponse(Response $response): Response
    {
        if (!in_array($response->httpCode(), self::FALLBACK_STATUSES, true)) {
            return $response;
        }

        $path = $response->request()->requestPath();

        if (!array_key_exists($path, self::BODIES)) {
            return $response;
        }

        $body = self::BODIES[$path];

        $response->setBody($body);
        $response->setHeaders([
            'Content-Type: application/json',
            'Cache-Control: no-store',
            'Content-Length: ' . strlen($body),
        ]);

        return $response;
    }
}

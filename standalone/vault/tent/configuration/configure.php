<?php

/**
 * Tent configuration for the standalone (Vault) stack.
 *
 * The rules are the production ones: the rules/ folder is not kept here, it is
 * copied from proxy/prod_configuration/rules/ at image build time (see
 * dockerfiles/kerghan_standalone/Dockerfile). Only locals.php is specific to
 * standalone (committed here, no secrets). No Navi and no /admin in
 * standalone.
 *
 * The custom middlewares used by the rules (CanonicalHostHeaderMiddleware,
 * SetClientIpMiddleware, CacheControlMiddleware, SetResponseHeadersMiddleware,
 * ProbeFallbackMiddleware) come from proxy/extension/, copied into the image
 * at build time (see dockerfiles/kerghan_standalone/Dockerfile).
 */

require_once __DIR__ . '/locals.php';

require_once __DIR__ . '/rules/frontend.php';
require_once __DIR__ . '/rules/probes.php';     // probes before backend: backend.php matches every *.json
require_once __DIR__ . '/rules/recovery_email.php'; // before backend, for the same reason
require_once __DIR__ . '/rules/backend.php';
require_once __DIR__ . '/rules/redirects.php';   // must stay last

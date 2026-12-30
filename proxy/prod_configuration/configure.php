<?php

use Tent\Configuration;
use Tent\Models\Rule;
use Tent\Handlers\FixedFileHandler;
use Tent\Handlers\ProxyRequestHandler;
use Tent\Handlers\StaticFileHandler;
use Tent\Models\Server;
use Tent\Models\FolderLocation;
use Tent\Models\RequestMatcher;

require_once __DIR__ . '/locals.php';

require_once __DIR__ . '/rules/frontend.php';
require_once __DIR__ . '/rules/probes.php';     // probes before backend: backend.php matches every *.json
require_once __DIR__ . '/rules/recovery_email.php';  // before backend, for its longer timeout
require_once __DIR__ . '/rules/backend.php';
require_once __DIR__ . '/rules/redirects.php';

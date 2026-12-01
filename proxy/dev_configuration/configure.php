<?php

require_once __DIR__ . '/locals.php';

require_once __DIR__ . '/rules/frontend.php';
require_once __DIR__ . '/rules/probes.php';     // probes before backend: backend.php matches every *.json
require_once __DIR__ . '/rules/backend.php';
require_once __DIR__ . '/rules/redirects.php';   // must stay last

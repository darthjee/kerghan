<?php

require_once __DIR__ . '/locals.php';

require_once __DIR__ . '/rules/frontend.php';
// shared_rules is proxy/prod_configuration/rules/, mounted by docker-compose (#630)
require_once __DIR__ . '/../shared_rules/probes.php';     // probes before backend: backend.php matches every *.json
require_once __DIR__ . '/../shared_rules/recovery_email.php';  // before backend, for its longer timeout
require_once __DIR__ . '/../shared_rules/backend.php';
require_once __DIR__ . '/../shared_rules/redirects.php';   // must stay last

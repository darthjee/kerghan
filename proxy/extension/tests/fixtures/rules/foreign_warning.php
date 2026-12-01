<?php

/**
 * RuleLoaderTest fixture: includes a helper that raises a warning from its
 * own file (not this one), then records a run on the `$counter` global.
 */

require __DIR__ . '/warning_helper.php';

$counter->append('run');

<?php

/**
 * RuleLoaderTest fixture: reads a global the test never declares, which
 * raises an "undefined variable" warning from this file.
 */

$counter->append($undeclaredGlobal);

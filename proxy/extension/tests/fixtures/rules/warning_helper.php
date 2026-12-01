<?php

/**
 * Helper for the foreign_warning.php fixture: raises a user warning from this
 * file, which the rule loader must not convert.
 */

trigger_error('warning from a helper file', E_USER_WARNING);

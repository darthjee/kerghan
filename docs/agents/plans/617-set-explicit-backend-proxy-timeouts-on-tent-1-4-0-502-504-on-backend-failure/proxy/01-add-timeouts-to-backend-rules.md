# Add timeouts to the backend rules

Add `'connect_timeout' => 2` and `'timeout' => 10` (PHP ints) to the `handler` array of the `.json`
backend rule, in both proxy trees. Extend each file's docblock with the shared note: the timeouts
bound how long one Apache/PHP worker is held while the backend is hung (the pool is shared with
static frontend routes), and Tent 1.4.0 answers an empty `502` on a transport failure and `504` on
a timeout. Leave the probes (`/health.json`, `/ready.json`) untouched; #613 covers them.

## Files to Change
- `proxy/dev_configuration/rules/backend.php` — add the two handler keys and the docblock note
- `proxy/prod_configuration/rules/backend.php` — same (the standalone copy must mirror this file)

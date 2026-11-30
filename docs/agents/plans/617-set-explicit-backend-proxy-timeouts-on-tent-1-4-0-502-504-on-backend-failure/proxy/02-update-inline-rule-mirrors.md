# Update the inline rule mirrors in the proxy tests

Three tests copy the backend rule inline in a private `buildBackendRule($backendHost, $cacheFolder)`
with a "keep in sync" docblock. Add the same `connect_timeout` / `timeout` keys there. Either
extract a shared support helper (for example `tests/support/BackendRuleFactory.php`, registered in
`tests/bootstrap.php`) that takes an optional `$timeout` argument defaulting to `10`, or add the
argument to each copy. A shared helper is preferred, so the rule is mirrored once.

## Files to Change
- `proxy/extension/tests/proxy/HostHeaderForwardingTest.php` — mirror gains the timeouts (or uses the helper)
- `proxy/extension/tests/proxy/ClientIpForwardingTest.php` — same
- `proxy/extension/tests/proxy/BackendSetCookieForwardingTest.php` — same
- `proxy/extension/tests/support/BackendRuleFactory.php` (new, optional) — single mirror of the rule
- `proxy/extension/tests/bootstrap.php` — require the new support file, if added

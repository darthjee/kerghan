# Proxy Plan: Refactor: Resolve PMD unused parameter and variable findings in proxy extension tests

Main plan: [plan.md](plan.md)

## Overview
Resolve 4 PMD `UnusedCode` findings in the proxy extension tests.

## Context
PHP ignores extra arguments passed to a closure, so the unused `int $code` parameter can be
dropped. `proc_open` requires `$pipes` by reference, so it must stay and be used.

## Implementation Steps

### Step 1 — Drop the unused closure parameter
Remove `int $code` from the no-op status closure in the three tests, keeping the return type and
any comment in the body.

### Step 2 — Use `$pipes`
In `StubUpstreamServer::start()`, close the child's stdin pipe (`fclose($pipes[0])`) after the
`is_resource` check. If PMD would still report it, add a scoped suppression with the reason.

## Files to Change
- `proxy/extension/tests/proxy/BackendSetCookieForwardingTest.php` — drop parameter
- `proxy/extension/tests/proxy/CallbackLandingRuleTest.php` — drop parameter
- `proxy/extension/tests/proxy/ProbeFallbackTest.php` — drop parameter
- `proxy/extension/tests/support/StubUpstreamServer.php` — close the stdin pipe

## CI Checks
- `proxy`: PHPUnit and PHPCS through `docker-compose` (see `.circleci/config.yml`)

## Notes
- Codacy only confirms the findings are gone after `main` is re-analysed.

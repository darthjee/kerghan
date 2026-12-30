# Refactor: Resolve PMD unused parameter and variable findings in proxy extension tests

## Context

Codacy (PMD) reports 4 `UnusedCode` findings in the proxy extension tests (static analysis of
`main`, commit 252f7d8f):

- Unused formal parameter `$code` in the no-op status closure passed to `ResponseSender`:
  - `proxy/extension/tests/proxy/BackendSetCookieForwardingTest.php:181`
  - `proxy/extension/tests/proxy/CallbackLandingRuleTest.php:173`
  - `proxy/extension/tests/proxy/ProbeFallbackTest.php:334`
- Unused local variable `$pipes` in `proxy/extension/tests/support/StubUpstreamServer.php:43`.
  `proc_open` requires it as a by-reference argument.

## What needs to be done

Proxy:

- Drop the `int $code` parameter from the three closures. PHP ignores extra arguments passed to a
  closure.
- For `$pipes`, use it (for example, close the stdin pipe, `fclose($pipes[0])`, after the
  `is_resource` check). If PMD still reports it, add a scoped suppression with the reason.

## Acceptance criteria

- [ ] The 4 findings no longer appear in Codacy after re-analysis of `main`.
- [ ] Test behaviour is unchanged.
- [ ] Proxy extension tests and PHPCS pass (through `docker-compose`).

# Add backend-failure tests (502/504)

Add `proxy/extension/tests/proxy/BackendFailureTest.php`, following the existing end-to-end
pattern: a temp work dir with `./cache`, `Configuration::reset()`, `Logger::setInstance(new
NullLoggerInstance())`, a `Tent\Models\Request`, and `RequestProcessor::handleRequest()`.

- **Backend down (502):** point the mirrored rule at `http://127.0.0.1:<free port>` with nothing
  listening. For several `.json` paths and methods (GET and POST at least), assert
  `httpCode() === 502` and `body() === ''`, so the response is never an empty `200`.
- **Backend hung (504):** add `tests/support/upstream/hang_router.php`, which sleeps (for example 3s)
  before answering, served by its own `StubUpstreamServer`, because `php -S` is single-threaded.
  Build the rule with `timeout => 1` to keep the test about 1s long, and assert `504` with an empty
  body. Add a control case where a hang shorter than the timeout still returns `200`.
- **Not cached:** after a `502`, assert that no cache entry was written (`cacheCodes` defaults to
  `2xx`).

## Files to Change
- `proxy/extension/tests/proxy/BackendFailureTest.php` (new) — 502/504 cases
- `proxy/extension/tests/support/upstream/hang_router.php` (new) — slow upstream router

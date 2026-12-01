# End-to-end test against the real probes.php

Add `ProbeFallbackTest`, extending #617's `Tent\Tests\Support\BackendFailureTestCase` (the base of `BackendDownTest` and `BackendHungTest`). The base already gives a scratch working dir per test (so `./cache` is isolated), `Configuration::reset()` in `setUp`/`tearDown`, a silenced logger, `forward($method, $path)` through `RequestProcessor` over real curl, and `cachedFileCount()`. Where the response headers need checking, run `ResponseSender` with a recording header emitter, as `ClientIpForwardingTest` does. Unlike every existing end-to-end test, it **loads the real rule file** instead of mirroring it (no `BackendRuleFactory`-style copy).

- Extend `BackendFailureTestCase::forward()` with an optional third parameter, `string $query = ''`, passed as the request's `'query'` (it is hardcoded to `''` today). Existing callers (`BackendDownTest`, `BackendHungTest`) stay unchanged. Update the base class docblock, which today names only #617's two tests.
- Resolve the root as `getenv('KERGHAN_REPO_ROOT') ?: '/kerghan'` (plan.md contract 3). A data provider yields the three trees: `dev` gives `proxy/dev_configuration`, `prod` gives `proxy/prod_configuration`, and `standalone` gives `standalone/vault/tent/configuration`. For each, set `$backendHost` and `require` `<tree>/rules/probes.php` (not `require_once`, since it's loaded once per tree; the base class has already reset the rules). A missing file is a test failure, not a skip.
- A separate test asserts that the three `probes.php` files are byte-identical (`hash_file('sha256', ...)` equal).
- For the unreachable case, point `$backendHost` at a loopback port nothing listens on, the same way `BackendDownTest` does.
- New router `proxy/extension/tests/support/upstream/probe_router.php`. #617's `hang_router.php` is not reused: it picks its delay from the path (`/hang/<ms>.json`), and the probe paths are fixed. The new router takes its behaviour from a `stub=` query parameter, sent through `forward(..., $query)` and forwarded by the proxy (the default with no `stub=` is `ok`). `ok` returns `200 {"app":"kerghan","status":"ok","version":"0.0.0"}`; `not_ready` returns `503 {"app":"kerghan","status":"error",...}`; `not_found` returns `404`; `crash` returns `500 {"statusCode":500}`; `hang` does `sleep(4)` then `200`. It also sets a `Set-Cookie` and an `X-Powered-By` header on every answer, so header leaks would show. `php -S` is single-threaded, so each `hang` case gets its own `StubUpstreamServer` (as in `BackendHungTest`).

Cases (each run against all three trees):

- **Unreachable:** `$backendHost` points at a free localhost port with nothing listening (reuse `StubUpstreamServer`'s free-port logic, or start and stop a stub). `GET /health.json` and `GET /ready.json` give `502` and the exact pinned body, with headers exactly the three from contract 1.
- **Hanging:** `hang` mode. `GET /health.json` gives `504` and the pinned body, and the elapsed time is **< 3.0s** (assert with `microtime(true)`). This is the diagnose `--max-time` invariant.
- **Passthrough:** `ok`, `not_ready`, `not_found` and `crash` reach the client with their status and body unchanged.
- **Matching:**
  - `HEAD /health.json` with the backend unreachable gives `502` and the rewritten headers.
  - `GET /health.json?x=1` with the backend unreachable gives the pinned body.
  - `POST /health.json` and `GET /HEALTH.json` are **not** handled by this rule: `RequestProcessor` with only the probe rule loaded returns Tent's missing or no-match response, not the pinned body.
- **No cache:** after an `ok` request, `cachedFileCount('./cache')` is `0`.

Docblock: explain why this test loads the real file (it locks the shipped timeouts and the byte-identity requirement), and point at #619 for moving the other end-to-end tests to the same approach.

## Files to Change

- `proxy/extension/tests/proxy/ProbeFallbackTest.php`: new.
- `proxy/extension/tests/support/upstream/probe_router.php`: new.
- `proxy/extension/tests/support/BackendFailureTestCase.php`: optional `$query` on `forward()`, docblock update.

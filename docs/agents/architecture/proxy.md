# Architecture — Proxy

Tent (`darthjee/tent`) is the single entry point on port 3000 in both dev and prod. It's a
small PHP reverse proxy/static file server, entirely backend-language-agnostic — it just
proxies to `http://backend:8080` and `http://frontend:8080` by container link alias (dev) or a
host-specific `$backendHost`/`$staticRoot` pair (prod). See
[How to Use Tent](../external/how-to-use-tent.md) for the full rule/middleware/cache reference —
this page only covers how Kerghan configures it.

## Rule loading order

`configure.php` requires rule files in order — order matters, later rules act as catch-alls:

1. `rules/frontend.php` — dev: proxies to Vite (HMR); prod: serves static `dist/` output
2. `rules/probes.php` — routes `GET`/`HEAD` on exactly `/health.json` and `/ready.json` to the
   backend with short timeouts and no cache (see [Health probes](#health-probes)). It must come
   before `backend.php`, which matches every `*.json`.
3. `rules/recovery_email.php` — routes only
   `POST /admin/users/<digits>/send-recovery-email.json` to the backend, with a longer timeout
   (see [Recovery email timeout](#recovery-email-timeout)). It must come before `backend.php`.
4. `rules/backend.php` — routes every `*.json`-suffixed URL to the NestJS backend, with
   `CanonicalHostHeaderMiddleware` and `SetClientIpMiddleware` in `prependMiddlewares` (the
   first must run before Tent's own `Host` rename, the second before its built-in cache) and
   `CacheCleanupMiddleware`, `CacheStalenessMiddleware` in `middlewares`, and explicit
   `connect_timeout`/`timeout` on its handler (see [Backend timeouts](#backend-timeouts))
5. `rules/redirects.php` — catch-all: `GET /path → /#/path` (302) — **must stay last**

There is no `rules/admin.php` — Kerghan has no admin UI (see `docs/agents/product.md`).

## Dev vs. prod configuration

`proxy/prod_configuration/rules/` is the single source of `frontend.php`, `probes.php`,
`recovery_email.php`, `backend.php` and `redirects.php`:

- **Prod** loads all five from its own `rules/` folder.
- **Dev** keeps only its own `proxy/dev_configuration/rules/frontend.php` (Vite proxy or local
  static files) and loads `probes.php`, `recovery_email.php`, `backend.php`
  and `redirects.php` from
  `../shared_rules/`, which is `proxy/prod_configuration/rules/` mounted read-only by
  docker-compose on `kerghan_proxy`.
- **Standalone** has no `rules/` folder in the repository: the image build copies
  `proxy/prod_configuration/rules/` into `/vault/tent/configuration/rules/`.

Edit a shared rule in `proxy/prod_configuration/rules/`; never copy it into another tree.

Dev and prod differ in where hosts/paths come from:

- **Dev** (`locals.php`): `$cacheFolder` and `$backendHost` (`http://backend:8080`, the
  container link alias). The frontend host (`http://frontend:8080`) is still hardcoded in
  `rules/frontend.php`.
- **Prod** (`locals.php.sample`, real `locals.php` gitignored on the actual host):
  `$backendHost`, `$staticRoot`, `$cacheFolder` — since production isn't a docker-compose
  network, the backend (Render) and static assets (SSH host) live at real URLs/paths, not
  container aliases.

## Custom extension code

`proxy/extension/lib/` holds custom PHP classes extending Tent's own `Tent\Middlewares`/
`Tent\Cache` namespaces, wired up via `proxy/extension/loader.php`:

- `CacheControlMiddleware` — sets an explicit `Cache-Control: max-age=<N>` header (used by the
  static-serving prod frontend rule).
- `CanonicalHostHeaderMiddleware` — turns every casing of the client's `Host` header into
  `Host`, so Tent's case-sensitive rename can't be bypassed (see
  [Tent behaviours](./security.md#tent-behaviours-the-security-model-relies-on), item 2).
- `ProbeFallbackMiddleware` — rewrites Tent's empty `502`/`504` on `/health.json` and
  `/ready.json` into a fixed `app: "kerghan"`, `status: "down"` body (see
  [Health probes](#health-probes)).
- `SetClientIpMiddleware` — overwrites `X-Forwarded-For` with Tent's own view of the client IP,
  so the backend can trust it.
- `TestHeaderMiddleware` — sample middleware demonstrating the extension pattern.
- `DomainHash` — derives a per-domain cache folder name (used internally by Tent's own caching).

This is deliberately a **small subset** of what Majora's own extension has. Majora's extension
also includes upload/photo-storage classes, a staff-access guard gating a `/staff/cache/...`
admin endpoint, and per-entity cache-cleanup maps — none of that was copied into Kerghan, since
it's coupled to concepts Kerghan doesn't have (an admin/staff role, file uploads, RPG entities).
Don't reintroduce that coupling without a product decision backing it — see `proxy.md` in
`.claude/agents/` for the full rule.

## Coding style

Proxy PHP follows **PSR-12**. The root `phpcs.xml` enforces it for `proxy/extension/lib`,
`proxy/extension/tests`, `proxy/dev_configuration` and `proxy/prod_configuration`. Codacy reads
the same ruleset, and you can check locally with `docker-compose run --rm proxy_lint`.

## Cache bypass (`X-Skip-Cache`)

The backend rule is an **opt-out** cache: Tent shared-caches every 2xx `*.json` response,
keyed by path and query string only (not by HTTP method or caller), unless the response carries
the header named by `'skip_cache_header' => 'X-Skip-Cache'`. The backend decides this per route
through its cache classes (`public`, `user-scoped`, `never`), declared with `@CachePolicy()`;
`user-scoped`, `never`, and any non-GET/HEAD response send `X-Skip-Cache`.

The same rule also carries the freshness and invalidation middlewares:

- `CacheStalenessMiddleware` (`maxAgeSeconds => 10`) serves entries older than 10s as they
  are and refreshes them from the backend, before the response is sent (see
  [Freshness](./caching.md#freshness)). The backend's `PUBLIC_MAX_AGE_SECONDS` mirrors this
  value.
- `CacheCleanupMiddleware` (`clear => ['collection','entity']`) clears the matching collection
  and entity cache entries on any POST/PATCH/PUT/DELETE.

The full strategy — classes, header table, freshness, invalidation, and Navi — lives in
[API Caching](./caching.md). Don't restate it here.

## Backend timeouts

The backend rule's `default_proxy` handler sets `'connect_timeout' => 2` and
`'timeout' => $backendTimeout ?? 10` (integer seconds; Tent 1.4.0 rejects anything else) in dev,
prod and standalone, instead of relying on Tent's `5`/`30` defaults. `$backendTimeout` is
optional and test-only (`BackendHungTest` lowers it to 1s): never set it in `locals.php`, so the
shipped timeout is always 10s. The one exception is the
[recovery email route](#recovery-email-timeout).

- **Why:** each proxied request holds one Apache/PHP worker until the backend answers. The worker
  pool is shared with the static frontend rule, so with a 30s timeout a modest request rate
  against a hung backend could use up every worker and take the frontend down too, even though
  the frontend does not need the backend.
- **Behaviour on failure (Tent 1.4.0):** when the backend is down or unreachable (connection
  refused, DNS failure, connect timeout), Tent answers an empty `502`. When it hangs past
  `timeout`, Tent answers an empty `504`. Neither is ever an empty `200`, and neither is cached
  (the rule only caches `2xx`).
- **Caveat:** `CacheStalenessMiddleware`'s refresh of a stale entry builds its own HTTP client
  with Tent's defaults (5s/30s), and the rule cannot override that.
- The health probes (`/health.json`, `/ready.json`) get their own, shorter timeouts (see
  [Health probes](#health-probes)).
- `proxy/extension/tests/proxy/BackendDownTest.php` and `BackendHungTest.php` cover the `502`/`504` behaviour.
- **Single source:** `proxy/prod_configuration/rules/backend.php`, shared by dev, prod and
  standalone (see [Dev vs. prod configuration](#dev-vs-prod-configuration)). The file reads only
  `$backendHost` and `$cacheFolder` (required, set by each tree's `locals.php`), plus the
  optional, test-only `$backendTimeout` (default 10), and only calls `Configuration::buildRule()`
  (no functions, classes or constants), so the tests can load it on its own, more than once.
  `proxy/extension/tests/proxy/BackendRuleTest.php` asserts that it ships `timeout` 10 and
  `connect_timeout` 2.

## Recovery email timeout

`rules/recovery_email.php` gives one route, `POST /admin/users/<digits>/send-recovery-email.json`,
a `timeout` of 55s (`connect_timeout` stays 2s).

- **Why:** the route waits for the email to be sent, and the backend may hold it for up to 45s
  (the bound of a `pidgey` send). Under the backend rule's 10s, Tent would answer `504` while the
  send was still running, leaving its delivery unknown. **Invariant:** `timeout` must stay above
  that bound. The route is admin-only, so the extra worker time is negligible; raising it for
  every route would let a hung backend tie up the workers shared with the frontend. Tent does not
  authenticate, so while the backend hangs any `POST` to this path holds its worker for 55s.
- **Matcher:** `regex` on the method and the request path, with a numeric id. Any other method or
  path falls through to `backend.php`, with its 10s.
- **Handler:** `default_proxy` to `$backendHost` with the `X-Skip-Cache` bypass, and the same two
  `prependMiddlewares` as `backend.php`. It has no cache middleware.
- **Single source:** `proxy/prod_configuration/rules/recovery_email.php`, shared by dev, prod and
  standalone. The file reads only `$backendHost`; `$backendTimeout` does not apply to it.
  `proxy/extension/tests/proxy/RecoveryEmailRuleTest.php` asserts its timeouts and matcher.

## Health probes

`rules/probes.php` keeps the Kerghan identity marker on the probes when the backend is down, so
`kerghan diagnose` can report "Kerghan, backend down" instead of "not Kerghan".

- **Matchers:** `GET` and `HEAD` on exactly `/health.json` and `/ready.json` (`exact`, so the
  query string is ignored and `/HEALTH.json` does not match). Any other method falls through to
  `backend.php`. Tent 1.4.0's curl client cannot forward `HEAD`: Tent answers `500`, as it
  already did under `backend.php`.
- **Handler:** `default_proxy` to `$backendHost` with `'cache' => false` (`default_proxy`
  caches `2xx` by default) and no cache middleware: probes are never cached.
  `CanonicalHostHeaderMiddleware` then `SetClientIpMiddleware` are in `prependMiddlewares`, as
  in `backend.php`, so a later edit that enables caching can't let a cache refresh replay the
  client's own `X-Forwarded-For` (see [security.md](./security.md)). `ProbeFallbackMiddleware`
  is the only entry in `middlewares`.
- **Timeouts:** `connect_timeout => 1`, `timeout => 2`. **Invariant:** `timeout` must stay
  strictly below the `--max-time` (3s) of `probe_http` in `standalone/bin/kerghan`, so a hung
  backend gets Tent's `504` and the marker before curl gives up. Change both together.
- **Fallback:** `ProbeFallbackMiddleware` turns Tent's empty `502` (unreachable) or `504` (timed
  out) on a probe path into a pinned body, keeps the status, and replaces every header with
  exactly `Content-Type: application/json`, `Cache-Control: no-store` and `Content-Length`. Any
  other status (including a backend `500` or `503`) passes through unchanged. The bodies are in
  [Health probes](./backend/request-pipeline.md#health-probes).
- **Single source:** `proxy/prod_configuration/rules/probes.php`, shared by dev, prod and
  standalone. The file reads no global other than `$backendHost`.
- `proxy/extension/tests/proxy/ProbeFallbackTest.php` loads the real file.

## Proxy end-to-end tests

The end-to-end tests under `proxy/extension/tests/proxy/` load the real rule files
(`rules/backend.php`, `rules/probes.php`) from `proxy/prod_configuration/rules/` through
`proxy/extension/tests/support/RuleLoader.php`, and run every case once, against that single
canonical file. There is no test mirror of a rule. The files are read under
`$KERGHAN_REPO_ROOT` (default `/kerghan`, where `proxy_tests` mounts them read-only).
`RuleLoader` extracts exactly the globals the test passes and turns a warning raised by the rule
file (such as reading an undeclared global) into an exception, so the globals contract above is
enforced.

`SharedRulesLayoutTest.php`, in the same folder, fails if a copy of a shared rule comes back (a
`rules/` folder in the standalone tree, or anything but `frontend.php` in the dev one) or if the
wiring is dropped (dev's `shared_rules` requires, the docker-compose mount, the standalone
Dockerfile's `COPY`).

See `.claude/agents/proxy.md` for the full rule-structure reference and local dev commands.

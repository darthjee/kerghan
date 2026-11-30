# Plan: Set explicit backend proxy timeouts on Tent 1.4.0 (502/504 on backend failure)

Issue: [617-set-explicit-backend-proxy-timeouts-on-tent-1-4-0-502-504-on-backend-failure.md](../../issues/617-set-explicit-backend-proxy-timeouts-on-tent-1-4-0-502-504-on-backend-failure.md)

## Overview

Set `connect_timeout: 2` and `timeout: 10` explicitly on the `.json` backend proxy rule in the dev,
prod and standalone Tent configurations, so that a hung backend holds an Apache/PHP worker for at most
10s rather than Tent's 30s default. Add proxy tests proving the Tent 1.4.0 failure behaviour
(empty `502` when the backend is down, `504` when it hangs past the timeout), and document both.

## Product check

Skipped: proxy configuration, tests and docs only. No new entity, endpoint, access rule or
user-facing feature.

## Agents involved

- [proxy](proxy.md)
- [standalone](standalone.md)

Docs (architect, after both agents finish):

- `docs/agents/architecture/proxy.md`: new "Backend timeouts" section (after "Cache bypass") covering
  `connect_timeout: 2` / `timeout: 10`, the reason (shared worker pool exhaustion would also take the
  static frontend down), the `502`/`504` empty-body behaviour, that `502`/`504` are never cached
  (`cacheCodes` default `2xx`), and the caveat that `CacheStalenessMiddleware`'s background refresh
  builds its own `CurlHttpClient` with Tent's defaults (5s / 30s), which the rule cannot override.
  Also reference it from "Rule loading order" item 2.
- `docs/agents/standalone/inner-stack.md`, "Tent and the frontend": note the timeouts and the
  `502`/`504` behaviour. The static frontend keeps working.
- `docs/agents/standalone/release-and-caveats.md`, "Caveats": a "Backend down" bullet next to
  "Failed migration": API calls answer `502`/`504` while the UI still loads; point to
  `kerghan status` / `kerghan logs`.

## Shared contracts

The backend rule's handler array, identical in all three trees apart from `host`:

```php
'handler' => [
    'type' => 'default_proxy',
    'host' => $backendHost,            // dev: 'http://backend:8080'
    'skip_cache_header' => 'X-Skip-Cache',
    'connect_timeout' => 2,
    'timeout' => 10,
],
```

- Both values must be PHP `int`s (Tent 1.4.0 `timeoutParam` throws on anything else).
- `standalone/vault/tent/configuration/rules/backend.php` stays byte-identical to
  `proxy/prod_configuration/rules/backend.php`, including any docblock text added to explain the
  timeouts.
- Docblock note, to be the same in all three files: the timeouts bound how long one worker is
  held while the backend is hung; Tent answers an empty `502` on a transport failure and `504` on a
  timeout.

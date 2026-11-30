# Standalone: prove and document the query-string-free Tent access log

## Problem

The standalone stack runs the stock Tent image, referenced as `${TENT_IMAGE}` in the inner compose file and written into `/vault/.env` at image build time. Whatever Apache configuration that image ships decides what reaches `docker logs`, and through it `kerghan logs` and `kerghan compose logs`.

Up to Tent 1.3.0 that configuration was inherited from Debian's `apache2.conf` through the `php:8.4-apache` base, and Tent did not touch it. Tent's Dockerfile enabled exactly one Apache module (`a2enmod rewrite`) and added no `conf-enabled` drop-in. So the active vhost line was:

```apache
LogFormat "%h %l %u %t \"%r\" %>s %O \"%{Referer}i\" \"%{User-Agent}i\"" combined
```

`%r` is the full request line: method, path **and query string**. The query string is where the OAuth App / GitHub App callback `code` and `state` arrive (`/integrations/oauth_app/callback` and `/integrations/github_app/callback` on the frontend origin, with GitHub appending `?code=…&state=…`). `Referer` is logged too, and can repeat those values.

Password-reset tokens are **not** affected: the reset link is `${FRONTEND_BASE_URL}/#/recover-password?token=…`, so the token sits in the URL fragment and is never sent to the server. Browsers also strip fragments from `Referer`. The smoke test still uses a `token=` query parameter as a generic marker.

The consequence: a self-hosted instance's own log files carried live credentials. This is a Bug with a security dimension, not a logging-preference issue.

**Status (2026-11-29):** the Tent-side fix shipped in Tent 1.4.0 ([tent#314](https://github.com/darthjee/tent/issues/314), [tent PR #317](https://github.com/darthjee/tent/pull/317)), and Kerghan already pins it (`tent=1.4.0` in the root `version` file, #620). What remains here is the Kerghan side: proving the result in the smoke test and documenting it, plus deciding how to handle the residual leaks Tent 1.4.0 documents (see [Residual risks](#residual-risks-documented-by-tent-140)).

## Current behaviour (reference)

| Location | Behaviour today |
|---|---|
| [dockerfiles/kerghan_standalone/Dockerfile](https://github.com/darthjee/kerghan/blob/main/dockerfiles/kerghan_standalone/Dockerfile) | Writes `TENT_IMAGE=darthjee/tent:<v>` into `/vault/.env`, reading `<v>` from the `tent=` line of the root `version` file (a single multi-arch tag, currently `1.4.0`). |
| [standalone/vault/docker-compose.yml](https://github.com/darthjee/kerghan/blob/main/standalone/vault/docker-compose.yml) | The `tent` service is `image: ${TENT_IMAGE}` with three read-only mounts: `./tent/configuration`, `./tent/static`, `./tent/extension`. No Apache path is mounted, and there is no `environment:` block on that service. |
| [docs/agents/standalone/inner-stack.md](https://github.com/darthjee/kerghan/blob/main/docs/agents/standalone/inner-stack.md) | Describes the `tent` service, the log files and the `/vault/.env` mechanism. Says nothing about what the access log format records. |
| [standalone/scripts/smoke_test.sh](https://github.com/darthjee/kerghan/blob/main/standalone/scripts/smoke_test.sh) | Sends `curl -s -o /dev/null "$BASE_URL$log_path"` with no query string and no `Referer`, then asserts only that `$log_path` appears in `tent.log`. It cannot detect this leak. |
| [dockerfiles/tent/Dockerfile @ 1.4.0](https://github.com/darthjee/tent/blob/1.4.0/dockerfiles/tent/Dockerfile) | `FROM php:8.4-apache`. Installs `00-tent-access-log.conf` (the `safe`/`combined` presets via `Define`/`<IfDefine>`) and `zz-tent-1-overrides.conf` (includes `/etc/apache2/tent.d/*.conf`) into `conf-enabled`, appends the `TENT_ACCESS_LOG_FORMAT` validation to `/etc/apache2/envvars`, creates `/etc/apache2/tent.d`. Still `CMD ["apache2-foreground"]`, no `ENTRYPOINT`. |
| [docs/guides/tent/reference.md @ 1.4.0](https://github.com/darthjee/tent/blob/1.4.0/docs/guides/tent/reference.md) | Documents `TENT_ACCESS_LOG_FORMAT`, the `/etc/apache2/tent.d/` drop-in path, and a "What can still be logged" section listing the residual risks. |
| [docs/guides/tent/extending-tent.md](https://github.com/darthjee/tent/blob/main/docs/guides/tent/extending-tent.md) | Documents the PHP extension hook at `/var/www/html/extension/loader.php`, and the precedent "to override them, mount or add another `.ini` file in `/usr/local/etc/php/conf.d/`". |
| [source/source/.htaccess](https://github.com/darthjee/tent/blob/main/source/source/.htaccess) | Contains only `RewriteEngine On` and `RewriteRule ^(.*)$ index.php [QSA,L]`. The `QSA` flag deliberately preserves the query string into PHP. |
| [proxy/extension/](https://github.com/darthjee/kerghan/tree/main/proxy/extension) | Kerghan already ships a Tent extension (`loader.php`, `lib/`, `tests/`, `phpunit.xml`), mounted at `/var/www/html/extension`. |

The structural point: **Apache writes the access line after PHP returns.** No matcher, middleware, handler or `loader.php` can change it. Kerghan cannot fix this through its existing Tent extension, which is why the format had to become configurable in the image itself — now done in Tent 1.4.0.

## Proposal

The configurability was added upstream in Tent ([tent#314](https://github.com/darthjee/tent/issues/314)) and released in Tent 1.4.0, which Kerghan already pins (#620). This issue covers the Kerghan side: consuming it and proving the result.

Tent 1.4.0 provides two documented ways to control the access log format:

1. An environment variable, `TENT_ACCESS_LOG_FORMAT`, that selects a named preset: `safe` (the default when unset or empty) or `combined` (the stock Debian format). Any other value makes the container stop at startup with an error listing the accepted presets (validated in `/etc/apache2/envvars`).
2. A drop-in directory, `/etc/apache2/tent.d/`: every `*.conf` file mounted there is included after the presets, so a drop-in always wins.

The `safe` format (the same, prefixed with `%v:%p `, is used for `vhost_combined`):

```apache
LogFormat "%h %l %u %t \"%m %U %H\" %>s %O %D \"%{User-Agent}i\"" combined
```

- `%m %U %H` (method, path, protocol) replaces `%r`, so the query string is dropped. This was chosen over redacting known keys, because a key allow-list always lags the next credential format.
- `Referer` is removed. `Cookie` and `Authorization` were never logged and stay out.
- `%D` (microseconds) is added to help diagnosis.

Kerghan does not set `TENT_ACCESS_LOG_FORMAT`. Relying on the new default is the point: a self-hosted instance must be safe without configuration.

### Semantics

1. A standalone instance's `tent.log` and `kerghan.log` contain the request path but never its query string or `Referer`.
2. The request path is still present, so diagnosis is not lost.
3. `kerghan compose logs tent` shows the same safe shape as `kerghan logs`, because both read the same container output.
4. The `safe` format is the **only** access-log format in standalone. The `tent` service has no `environment:` block and no `tent.d/` mount, and Kerghan adds neither, so an operator cannot set `TENT_ACCESS_LOG_FORMAT` or mount a drop-in. Those are Tent features for other Tent consumers; Kerghan standalone does not expose them.
5. Kerghan sets no Tent log configuration of its own, and adds no Apache file under `standalone/`.

### Log line shape

Before, for a callback request:

```
1.2.3.4 - - [26/Nov/2026:12:00:00 +0000] "GET /auth/callback.json?code=abc&state=xyz HTTP/1.1" 200 1234 "https://example.test/start?token=abc" "Mozilla/5.0"
```

After:

```
1.2.3.4 - - [26/Nov/2026:12:00:00 +0000] "GET /auth/callback.json HTTP/1.1" 200 1234 5678 "Mozilla/5.0"
```

### Apache error log

The error log (`/dev/stderr`) is a separate channel and is not covered by `LogFormat`. Tent 1.4.0 has already characterised it: it **does** leak the `Referer` (see [Residual risks](#residual-risks-documented-by-tent-140)).

**Decision: fix it upstream, out of this issue.** [darthjee/tent#356](https://github.com/darthjee/tent/issues/356) asks Tent to ship a default `ErrorLogFormat` without the `Referer`. #622 is the Kerghan follow-up: it bumps Tent to that release and adds the error-log assertions. This issue ships now with the access-log proof only, and documents the error-log leak as a known, tracked gap.

Alternatives rejected:

- **Make 606 wait for the new Tent release.** This would delay the access-log proof for no gain, since the two logs are independent.
- **A Kerghan `tent.d/` drop-in with its own `ErrorLogFormat`.** This reverses "Kerghan adds no Apache file". It would also protect only Kerghan and encode a Tent default as Kerghan configuration, the same reasoning as for the access log.
- **Lowering Tent's `LOG_LEVEL`.** PHP notices and warnings raised during a request carry the same `referer:` suffix, so it does not close the leak.

Both channels reach `tent.log`, because the collector follows `docker logs`, which merges stdout and stderr. So until #622 lands, a `tent.log` line from the **error** log may still contain a `Referer` value. This issue's assertions are therefore scoped to access-log lines.

### Residual risks documented by Tent 1.4.0

Tent PR #317 and the "What can still be logged" section of Tent's `reference.md` list these, unchanged by 1.4.0:

1. **The error log carries the full `Referer`, query string included.** Apache's default `ErrorLogFormat` appends `referer: <value>` to `error_log()` messages, including the lines Tent's own `Logger` writes. This happens under both presets and with the default `LOG_LEVEL=debug`. Observed on the built image:

   ```text
   [php:notice] ... [client 127.0.0.1:52822] [DEBUG] [404] - no rules matched — method: GET, uri: /probe, referer: http://x/?ref=LEAK
   ```

2. **The `safe` format logs the HTTP Basic user name through `%u`.** The password is not logged, but a client that sends an API key as the user name leaks it into the access log.
3. Already known: tokens placed in the path itself are logged, and `%h` (client address) is personal data.

### HTTP Basic user name (`%u`)

**Decision: accepted and documented, no fix.** Kerghan never uses HTTP Basic: sign-in uses session cookies, and password reset is a `POST` to `reset-password.json`. No Kerghan client (backend, frontend, proxy, standalone CLI) sends `Authorization: Basic`. A user name only lands in `tent.log` if a third party sends one unprompted, and the password never does.

- `docs/agents/standalone/inner-stack.md` records this as an accepted residual, alongside "tokens in the path" (Kerghan has no route carrying a token or code in its path) and `%h`.
- The smoke test pins the part that matters: the Basic **password** never reaches any access-log line. It does not assert on the user name, which is a field Tent owns.
- No upstream ask, and no Kerghan `tent.d/` drop-in to remove `%u`.

Tent 1.4.0 also strips the query string from `ProxyRequestHandler`'s debug line that logs the upstream URL; the upstream request still receives it.

## Scope

**In scope**

- `standalone/scripts/smoke_test.sh`: the access-log assertions (query string, `Referer`, Basic password), on both the online variant and `SMOKE_EXPECT_OFFLINE=true`.
- `docs/agents/standalone/inner-stack.md`: the access-log shape, the known error-log gap (#622), the accepted residuals (`%u`, tokens in the path, `%h`), and a note that `tent.log*` lines logged before the upgrade keep the old format until rotation.
- `docs/agents/environment-variables/standalone.md`: a note that `TENT_ACCESS_LOG_FORMAT` is a Tent-side variable that standalone deliberately does not expose: it is not in the allowlist and not passed to the `tent` service.
- Release notes for the standalone release that ships this: the new access-line shape, the fact that the old format can't be restored, and the note about lines logged before the upgrade.

**Out of scope**

| Item | Where it goes |
|---|---|
| Tent version bump | Done (#620). |
| Apache error-log `Referer` | Upstream [darthjee/tent#356](https://github.com/darthjee/tent/issues/356); Kerghan side #622. |
| Standalone file logs on the host | #596 (blocked by this issue and #622). |
| Development compose (`kerghan_proxy`) | Needs no work. It runs `darthjee/tent:1.4.0`, kept in step with `version` by `scripts/bump_tent.sh`, so it already has the safe default. |
| Render (`kerghan` backend service) | Not affected: it runs only the backend, with no Tent or Apache. |
| Production frontend host | #623. It runs a copied Tent source on shared Apache hosting, with the host's `combined` format, which Kerghan can't change. It is latent until the OAuth/GitHub App integrations are enabled there. |
| Any Kerghan Apache configuration (`tent.d/` drop-ins) or `TENT_ACCESS_LOG_FORMAT` setting | Not used, by design. |
| Changes to the `logs` collector or `/vault/.env` | Not needed. |

## Expected

- After a request carrying a query string, no access-log line in `tent.log` contains that query string.
- After a request carrying `Referer`, no access-log line in `tent.log` contains that `Referer` value, nor the `Referer` host.
- After a request carrying HTTP Basic credentials, no access-log line contains the password. Logging the user name (`%u`) is an accepted, documented residual.
- Error-log lines are excluded from these checks; they are covered by #622.
- The request path still appears in `tent.log`, so triage by path keeps working.
- After a request with a query string that reaches the backend, `kerghan.log` records the path but not the query string.
- `kerghan compose logs tent` honours the same format as `tent.log`.
- The existing assertions on RFC 3339 timestamps, mode `600` and file ownership keep passing, confirming the collector still parses the line.
- The smoke test fails if any of the above regresses.

## Backward compatibility

- **Kerghan's own tooling is unaffected.** The `logs` collector (`collect.sh`) reads only the leading RFC 3339 timestamp. Neither the `kerghan` CLI (`logs`, `compose logs`, `diagnose`) nor `standalone/scripts/verify_client_ip.sh` parses the access line.
- **External parsers are affected.** An operator may point a `combined` parser (GoAccess, a log-shipper pattern, a fail2ban filter) at `tent.log` or at `kerghan compose logs tent`. The request field keeps its shape. The fields after the status and bytes change from `"<referer>" "<ua>"` to `<%D> "<ua>"`, so a strict `combined` parser rejects or mis-reads the new lines. The release notes describe the new shape.
- **No escape hatch (decision).** Standalone offers no way back to `combined`. Restoring it would bring back the leak, and adding pass-through would mean `config`/allowlist plumbing, docs and tests for a setting whose only use is to turn the leak back on. If an operator asks for one, it gets its own issue.
- **Mixed formats after upgrade.** Old lines in `tent.log*` keep the `combined` shape until rotation ages them out (see Edge cases). Downgrading the standalone image to one pinned to Tent < 1.4.0 brings `combined` back for new lines.
- **Configuration contract unchanged.** There are no new `config` keys, no change to `/vault/.env` (`TENT_IMAGE`, `KERGHAN_VERSION`, `LOGS_IMAGE`) and no change to the inner compose file.

## Design decisions

| Decision | Choice | Rationale |
|---|---|---|
| Where configurability lives | Tent, released as an image | Apache writes the line after PHP returns; no PHP-side extension can reach it. |
| Default vs opt-in | Default changes; `TENT_ACCESS_LOG_FORMAT=combined` restores the old format | The leak is Tent's inherited Debian default, not a Kerghan mistake. An opt-in would leave every self-hosted instance exposed by default. |
| Configuration surfaces | `TENT_ACCESS_LOG_FORMAT` preset (`safe`/`combined`) **and** `/etc/apache2/tent.d/*.conf` drop-ins (shipped in Tent 1.4.0) | The variable covers the common case; the drop-in keeps a full override possible without forking the image. |
| Query string handling | Dropped entirely with `%U`, not redacted | A key allow-list always lags the next credential format. |
| `Referer` | Dropped | It repeats `code`, `state` and `token` values from the callback URL. |
| Standalone escape hatch (`TENT_ACCESS_LOG_FORMAT` pass-through or `tent.d/` mount) | None | Its only use would be to turn the leak back on; the new shape is announced in the release notes. A future request gets its own issue. |
| Kerghan sets the variable | No | Setting it would encode the safe behaviour as Kerghan configuration instead of a Tent default, and would leave other consumers exposed. |
| Kerghan bridge (`tent.d/` drop-in under `standalone/`) for the access log | Not used | Dead code once Tent's default already strips the query string. (Also not used for the error log; see the error-log decision below.) |
| `%D` duration | Tent-owned; Kerghan does not assert on it | Kerghan must not assert on a field another repository controls. |
| HTTP Basic user name (`%u`) in the `safe` preset | Accepted and documented; only the password's absence is asserted | Kerghan never uses Basic auth, so nothing it sends lands there. Asserting on the user name would pin a field Tent owns. |
| Error-log `Referer` leak | Fixed upstream ([tent#356](https://github.com/darthjee/tent/issues/356)), consumed and asserted in #622; documented as a known gap here | Already characterised by Tent 1.4.0, so no probe is needed to discover it. Keeping it out lets the access-log proof ship now, and keeps "Tent owns the default" consistent across both logs. |
| Tent version bump | Done: `tent=1.4.0` in the root `version` file (#620, after 1.3.0 in #612/#616) | The pin was a prerequisite; it is now met. The Dockerfile reads a single multi-arch tag, so no `TARGETARCH` mapping is involved. |

### Edge cases (pinned)

- `TENT_ACCESS_LOG_FORMAT` cannot be set in standalone (see Semantics item 4). For other Tent consumers, Tent documents that `combined` restores the leak and that an invalid value stops the container; neither applies here.
- A request with no query string logs a request field identical to today's: `%r` and `%m %U %H` both render `"GET /path HTTP/1.1"`.
- A request whose query string is empty but which has a trailing `?` logs the path without the `?`.
- The `logs` collector parses the line's first field as an RFC 3339 timestamp and only that; the rest of the line shape is not parsed, so the format change does not affect rotation or the `--since` resume logic.
- When file logs are off, `kerghan compose logs tent` still shows the safe shape, because the format applies at Apache, not at the collector.
- Rollback of the Tent pin is manual: no automated rollback exists. A bad pin surfaces as a failed first pull on the `tent` service.
- The offline variant needs the matching Tent tarball in `standalone/images/<arch>/`; a missing tarball fails the preload, not the log format.
- **Lines logged before the upgrade survive it.** File logs rotate at 10 MB and keep `.log.1` to `.log.5` on the data volume. An instance upgraded from a Tent version older than 1.4.0 keeps its old `combined` lines, query strings included, until rotation ages them out. Container output is lost when the container is recreated, but the files are not. **Decision: document only.** `inner-stack.md` and the release notes say so, and operators who had the OAuth/GitHub App integrations enabled can delete the old `tent.log*` files by hand. No purge code: it would add state and delete diagnostic history the operator may want.
- **`kerghan.log` is safe independently of Tent.** The backend's `RequestContextMiddleware` (`backend/src/core/request-context.middleware.ts`) logs `req.originalUrl.split('?')[0]`, so it strips the query string itself, and it logs no `Referer`. The smoke test pins this with a request that reaches the backend (`/health.json`), since the `/smoke-logs-*` probe is not forwarded there.
- **Timing.** Each negative assertion runs only after `wait_for_log_line` has seen the access line for the same request. That way a late line cannot make an absent token look like a pass.
- **Literal matching.** Negative checks use `grep -F`, so `smoke.test` is not read as a regex whose `.` matches any character.

## Implementation notes

- Prerequisite (met): Tent 1.4.0, whose default access log format drops the query string and `Referer` ([tent#314](https://github.com/darthjee/tent/issues/314)), is published and pinned in Kerghan (#620). This issue is no longer blocked.
- Kerghan files touched: `standalone/scripts/smoke_test.sh` (new assertions) and `docs/agents/standalone/inner-stack.md` (document the access log shape under the existing log files section, plus a short "known gap" note: the error log still records the `Referer` until #622; #622 removes that note. Also list the accepted residuals: the HTTP Basic user name via `%u`, tokens in the path (none in Kerghan's routes) and `%h`). `docs/agents/environment-variables/standalone.md` gets a note that `TENT_ACCESS_LOG_FORMAT` is a Tent-side variable that standalone deliberately does not expose.
- `standalone/vault/docker-compose.yml` needs no change: the `tent` service passes no environment and Kerghan relies on the image default.
- The `logs` collector in `standalone/vault/logs-collector/collect.sh` needs no change. It follows `docker logs -f -t` and validates only the RFC 3339 timestamp in the first field.
- The `/vault/.env` contract is unchanged. The smoke test asserts its keys are exactly `TENT_IMAGE`, `KERGHAN_VERSION` and `LOGS_IMAGE`; nothing here alters that.
- `bin/release_kerghan_standalone.sh` (verified): it saves `darthjee/tent:<tent=>` from the root `version` file as a single multi-arch tag into `standalone/images/<arch>/tent.tar`, so the offline variant picks up 1.4.0 with no change here.

## Testing

`standalone/scripts/smoke_test.sh`, extending the existing log checks:

1. Request `"$BASE_URL$log_path?token=SMOKE_QUERY_$RUN_ID"` with `-H "Referer: https://smoke.test/secret?token=SMOKE_REF_$RUN_ID"` and `-u "smoke:SMOKE_PASS_$RUN_ID"`.
2. Request `"$BASE_URL/health.json?token=SMOKE_BE_$RUN_ID"` with `-A "smoke-be-$RUN_ID"` through Tent, which reaches the backend. The smoke test already polls `/health.json`, so the unique User-Agent is what identifies this request's access line. The User-Agent is part of both presets.
3. Assert `tent.log` contains an access-log line with `"GET $log_path HTTP/`, and one line containing both `"GET /health.json HTTP/` and `smoke-be-$RUN_ID`. This proves the path is still logged and that no query string follows it.
4. Select the access-log lines: drop the Apache error-log lines, which carry a `[<module>:<level>]` tag such as `[php:notice]` or `[core:error]` after the collector's timestamp. Wait for both access lines first (`wait_for_log_line`). Then assert with `grep -F` that none of the remaining lines contains `SMOKE_QUERY_$RUN_ID`, `SMOKE_REF_$RUN_ID`, `SMOKE_PASS_$RUN_ID`, `SMOKE_BE_$RUN_ID` or `smoke.test`. The user name `smoke` is not asserted either way.
5. Wait for the backend `request` line for `/health.json` in `kerghan.log`, then assert with `grep -F` that `kerghan.log` contains no `SMOKE_BE_$RUN_ID`.
6. Assert the same on `kerghan compose logs tent` output, so the two read paths agree.
7. Keep the existing RFC 3339, mode `600` and owner assertions: they already prove the collector still parses the reshaped line.

The error log is not asserted here. #622 adds those assertions after the Tent bump that ships [tent#356](https://github.com/darthjee/tent/issues/356).

Regression guard:

- Run the suite with `SMOKE_EXPECT_OFFLINE=true` as well, so the offline variant is covered and the preloaded Tent tarball is confirmed present in the inner daemon.

## Context

Origin: split out of #596 (standalone file logs) so the security fix could ship on its own. #596 depends on this issue: its file logs must not record query strings. #596 is also blocked by #622 (cross-referenced on #596): while #622 is open, error-log lines can still carry a `Referer`, and file logs persist on the host.

Follow-ups spawned during enhancement: #622 (Kerghan: error-log `Referer`, blocked by [darthjee/tent#356](https://github.com/darthjee/tent/issues/356)) and #623 (production frontend host's access log). Labels: `Bug`, `Feature`, `shipit`, `Spawned`.

Affected area: `standalone/scripts/` and `docs/agents/standalone/`. Requires a `security` review.

Cross-repo prerequisite (met): [tent#314](https://github.com/darthjee/tent/issues/314), shipped in Tent 1.4.0 via [tent PR #317](https://github.com/darthjee/tent/pull/317). The Kerghan-side bump landed in #620 (1.3.0 before it in #616).

Reference docs: `docs/agents/standalone/inner-stack.md` (inner stack, log files, `/vault/.env`), `docs/agents/environment-variables/standalone.md` (allowlist and pass-through contract), Tent's `docs/guides/tent/reference.md` at 1.4.0 (`TENT_ACCESS_LOG_FORMAT`, `tent.d/`, "What can still be logged") and `docs/guides/tent/extending-tent.md`.

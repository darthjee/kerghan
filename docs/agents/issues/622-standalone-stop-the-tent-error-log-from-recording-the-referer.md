# Issue: Standalone: stop the Tent error log from recording the Referer

## Description

Kerghan side of darthjee/tent#356. Tent [1.5.0](https://github.com/darthjee/tent/releases/tag/1.5.0) ships a default Apache `ErrorLogFormat` without the `Referer`. This issue proves the fix with a smoke-test assertion and retires the "known gap" notes #606 added.

Split out of #606 during enhancement, so the access-log proof shipped without waiting on a new Tent release. **No longer blocked:** darthjee/tent#356 closed on 2026-12-02, and Tent 1.5.0 was published the same day. #633 has already bumped Kerghan to it: `tent` and `tent-test` are pinned by digest in `images`, the version mentions are synced, and `docs/agents/external/tent/reference.md` has the new "Error log" section. Requires a `security` review.

## Problem

Tent 1.4.0 made the Apache access log safe by default (no query string, no `Referer`), and #606 proves that for the standalone stack. Up to 1.4.0, the Apache **error** log still leaked the full `Referer`, query string included: Apache's default error-log format appends `, referer: <value>` to every request-context line, including Tent's own `Logger` output at the default `LOG_LEVEL=debug`. In standalone this reaches `docker logs`, and through it `kerghan logs`, `kerghan compose logs tent` and `tent.log`.

The fix belongs in Tent, and Tent 1.5.0 ships it (darthjee/tent#356). Kerghan already runs 1.5.0 (#633), so the leak should be gone in practice. Nothing proves it yet, though, and the docs and the smoke script still describe it as a pending gap. This issue is the Kerghan side.

## Expected Behavior

- After a request carrying a `Referer` and a query string that produces an Apache error-log line, no line of `tent.log` or `kerghan compose logs tent` (error lines included) holds either value, in both the online and the offline standalone images.
- Error lines keep every other field (time, `[module:level]`, `[pid:tid]`, `[client ip:port]`, message) in the same order.
- Kerghan still ships no Apache configuration of its own and does not pass `TENT_ERROR_LOG_FORMAT` to the `tent` service, unless the fallback below is needed.
- The docs no longer describe the error-log `Referer` leak as a known gap, and they say what older `tent.log*` lines still hold.

## Solution

- The Tent bump to 1.5.0 is already done (#633). `scripts/bump_tent.sh --check` must still pass.
- Extend `standalone/scripts/smoke_test.sh` with an error-log check (see Testing strategy). It sends a `POST` to a no-rule path carrying a `Referer` and a query string, proves that its error-log line exists, and proves that neither value reaches `tent.log` or `kerghan compose logs tent`.
- Update `docs/agents/standalone/inner-stack.md`: remove the "known error-log `Referer` leak" note that #606 added.
- Update the `#622` comments in `standalone/scripts/smoke_test.sh` (the header and `access_lines`).
- Kerghan still sets no Apache configuration of its own (no `tent.d/` drop-in) and no Tent log variable, unless the fallback in Alternative solutions is needed.

### Scope

#### In scope

1. ~~**Tent bump**~~: done in #633 (Tent 1.5.0 for `tent` and `tent-test`, pinned by digest, version mentions synced). Only verify that `scripts/bump_tent.sh --check` passes and that no `1.4.0` mention of the Tent image is left outside history notes.
2. ~~**Vendored Tent docs**~~: done in #633. `docs/agents/external/tent/reference.md` gained the "Error log" section, `TENT_ERROR_LOG_FORMAT` and the updated "What can still be logged".
3. **Smoke test**: an error-log `Referer` assertion over `tent.log` and `kerghan compose logs tent`. It first proves that the expected error-log line exists, so the check is not vacuous. Also update the script's `#622` comments:
   - The header says error-log lines are excluded until #622.
   - The `access_lines` comment says #622 must re-check its filter, which relies on the `[<module>:<level>]` tag. Tent 1.5.0's safe format keeps `[%-m:%l]`, so the filter stays valid, and the comment says so instead of pointing at #622.
4. **`docs/agents/standalone/inner-stack.md`**:
   - Remove the "Known gap" note #606 added.
   - Add an upgrade note, mirroring the existing access-log upgrade note: error lines written before Tent 1.5.0 keep their `referer:` suffix until rotation ages `tent.log*` out.
   - Extend its "Accepted residuals" bullet to error lines:
     - the `[client ip:port]` field (personal data, like `%h`);
     - secrets placed in the path;
     - request data inside Apache's own messages, for example `AH00126: Invalid URI in request GET /x?token=...` for a malformed request, query string included (per Tent's reference);
     - free text Tent does not control (PHP diagnostics, `OutputGuard failure message:`, cache-refresh exception reasons).
5. **Other docs that still name #622 as pending**:
   - `docs/agents/standalone/release-and-caveats.md`, the "Query strings in `tent.log`" caveat: drop the error-log part, keep the part about lines from before 1.4.0.
   - `docs/agents/standalone/release-and-caveats.md`, the Testing table row: replace "error-log lines are excluded from these checks until #622" with the new error-log check.
   - `docs/agents/environment-variables/standalone.md`, the `TENT_ACCESS_LOG_FORMAT` paragraph: Tent 1.5.0 ships `TENT_ERROR_LOG_FORMAT` (`safe` by default, or `stock`). Name it there too as deliberately not exposed (not on the allowlist, not passed to the `tent` service): its only use (`stock`) would turn the error-log `Referer` leak back on.

#### Out of scope

- The Tent bump and the vendored-docs refresh (done in #633).
- Production. It deploys Tent's code, not the `darthjee/tent` Docker image; only the standalone distribution runs the image.
- Any Kerghan-side Apache configuration (`tent.d/` drop-in) or Tent log variable (`TENT_ERROR_LOG_FORMAT`, `LOG_LEVEL`). Kerghan relies on Tent's defaults. The one exception is the fallback in Alternative solutions, used only if Tent 1.5.0 fails the smoke check.
- Rewriting or purging existing `tent.log*` files. That stays a documented operator step.

#### Other changes in the Tent release

Tent 1.5.0 carries only darthjee/tent#356 (PR darthjee/tent#357, plus the version bump in darthjee/tent#358), so there is nothing else to absorb or spin off. If the smoke test still turns up a mechanical adaptation the bump needs, it is absorbed here. Anything that adopts a new Tent feature gets its own issue.

### Edge cases

1. **Error-line sources.** Tent `Logger` lines (`[php:notice] [DEBUG] …`), PHP notices, warnings and fatals, and Apache core errors all go through Apache's `ErrorLogFormat`, so one default format covers them all. Lines without request context never carried `referer:`. The smoke test proves one source (a Logger line); darthjee/tent#356's own `check_image` covers the others.
2. **The message body itself.** Tent `Logger` lines carry `uri: …` and `upstream: …`. Tent confirmed:
   - both hold the request path only (`parse_url(REQUEST_URI)['path']`; the logged upstream URL is built from the path);
   - upstream-failure `url:` fields have the query stripped;
   - no Logger call writes a request header or body.

   So no Tent issue is needed. The error-log assertion still checks a query-string marker as a regression guard, at no extra cost (same request). What can still reach error lines:
   - free text Tent does not control (PHP diagnostics, `OutputGuard failure message:`, exception reasons);
   - request data inside Apache's own messages (malformed-request lines);
   - secrets placed in the path itself, which Kerghan already accepts (no route carries one).
3. **Kerghan's own middlewares** (`proxy/extension/lib`) call no `Logger`/`error_log`. Only a PHP diagnostic raised in them reaches the error log, and Tent's format covers it.
4. **Lines written before the upgrade.** `tent.log` and `tent.log.1`–`.5` keep their `referer:` suffixes until rotation. The old container's Docker json log goes when the container is recreated, but the collector's files persist. The `inner-stack.md` upgrade note says so. Like the access-log note, it tells operators who had the OAuth App or GitHub App integrations enabled that they can delete the old `tent.log*` files by hand.
5. **Online and offline images.** The offline image loads Tent from the preloaded `tent.tar`, which follows the `images` pin #633 updated. The error-log check passes in both smoke modes.
6. **Lowering `LOG_LEVEL`** is not a workaround: PHP diagnostics carry the same suffix. Already out of scope.

### Backward compatibility

1. **Line shape.** Error lines lose their trailing `, referer: <value>`.
   - Nothing in Kerghan parses error lines: the collector copies them, `kerghan logs` tails them, and the smoke test's `access_lines` filter drops `[module:level]` lines. Only an operator's external parser would notice, and the `inner-stack.md` upgrade note says so.
   - Tent 1.5.0's `safe` default, shipped as `/etc/apache2/conf-enabled/00-tent-error-log.conf`, is confirmed by the vendored reference to be exactly the format proposed here: `[%{u}t] [%-m:%l] [pid %P:tid %{g}T] %7F: %E: [client\ %a] %M`. That is Apache's built-in layout minus the suffix, so nothing else changes.
2. **No escape hatch in standalone.** `TENT_ERROR_LOG_FORMAT` is not on the allowlist and is not passed to the `tent` service, for the same reason as `TENT_ACCESS_LOG_FORMAT`: its only use would be to turn the leak back on.
3. **Upgrade path.** No config migration, environment variable or volume change. `kerghan update` to the first Kerghan release carrying #633 pulls the new image, and the recreated `tent` container uses the new format. Old and new lines coexist in `tent.log*` until rotation (edge case 4).
4. **Dev and CI stack.** #633 also moved `tent-test` (`proxy_lint`, `proxy_tests`). No proxy test asserts on error-log contents, so the error-log change breaks nothing there.

### Testing strategy

Confirmed with Tent (answers to Kerghan's questions); the probe line shape matches the 1.5.0 reference's `safe` example:

- **Probe request:** `POST /smoke-err-$RUN_ID?token=SMOKE_ERR_Q_$RUN_ID` with `Referer: https://smoke.test/secret?token=SMOKE_ERR_REF_$RUN_ID`.
  - No standalone rule matches it: `probes.php` takes GET/HEAD on exact paths, `backend.php` needs `.json`, and `frontend.php` and `redirects.php` are GET only.
  - It falls through to Tent's built-in `MissingRequestHandler`, which always writes, at the default `LOG_LEVEL=debug`:
    `[php:notice] [pid …] [client …] [DEBUG] [404] - no rules matched \xe2\x80\x94 method: POST, uri: /smoke-err-<id>`.
  - It depends on neither the backend nor cache state.
- **Non-vacuous:** first wait for a `tent.log` line holding both `[DEBUG]` and `/smoke-err-$RUN_ID`. The path is the stable anchor: Logger message text has no stability guarantee, so `no rules matched` is at most an extra check. Never match on the `—`, which Apache escapes to `\xe2\x80\x94`.
- **Assertion:** no line of `tent.log` or `kerghan compose logs tent`, error lines included, holds `SMOKE_ERR_REF_$RUN_ID`, `SMOKE_ERR_Q_$RUN_ID` or `smoke.test`.
- **Proof it bites:** a one-off manual run during implementation, not committed. Give the inner `tent` service `TENT_ERROR_LOG_FORMAT=stock` (Tent's own way to restore Apache's stock format, for example through a temporary edit of the inner compose file), run the smoke test, and confirm the new check fails because the line ends with `, referer: https://smoke.test/…`. Record the result in the PR. This replaces the original plan to run against the 1.4.0 pin, which is no longer the pin.
- **Fragility, documented in the script:** the probe stops producing a line if standalone ever sets `LOG_LEVEL` above debug, or if a Kerghan rule starts matching non-GET requests to arbitrary paths.
- Runs in both the online and the offline smoke modes.

### Performance & security

**Performance:** none material. The log format changes (lines get slightly shorter), the smoke test adds one request and one wait-for-line, and the fallback drop-in, if ever needed, is one directive loaded at startup.

**Security:**

1. **Exposure before 1.5.0.** Kerghan's own flows already limited it. The OAuth App and GitHub App callback pages are served with `Referrer-Policy: no-referrer` (`standalone/vault/tent/configuration/rules/frontend.php`), and the frontend strips `code`/`state` with `replaceState`, so the browser does not send a callback URL as `Referer` on later requests. What remained was a `Referer` coming from outside Kerghan.
2. **Accepted residuals in error lines after the fix:**
   - `[client ip:port]`;
   - secrets in the path (no Kerghan route carries one);
   - request data inside Apache's own messages (for example `AH00126` for malformed requests);
   - free text Tent does not control.

   All are documented in `inner-stack.md` (In scope, item 4).
3. **Old lines** keep `referer:` until rotation. This is documented, with the delete-by-hand advice (Edge cases, item 4).
4. **Supply chain:** the bump (#633) went through the digest pin (#615). The review confirms that the `tent` and `tent-test` digests in `images` are the official 1.5.0 release's.
5. **Test data:** the smoke markers are random per-run fake values, never real secrets.
6. **Fallback drop-in, if used:** a static, read-only (`:ro`) file mounted in the inner stack, with no new secret or operator input.
7. **Upstream logs:** Tent still forwards the `Referer` upstream (per its reference). The Kerghan backend's own request logging is outside this issue.

**`security` review checks:**

- items 1, 2, 4 and 6 above;
- `TENT_ERROR_LOG_FORMAT` reaches neither the allowlist nor the `tent` service;
- the new assertion fails with `TENT_ERROR_LOG_FORMAT=stock`, so it is not vacuous;
- if the fallback is used, the drop-in removes only the `Referer` and keeps the module, level and client fields.

### Alternative solutions

**Chosen: wait, test, fix only if needed.**

1. ~~#622 stays blocked until Tent ships darthjee/tent#356.~~ Shipped in 1.5.0 and bumped in #633.
2. Add the error-log smoke check (see Testing strategy).
3. If the check passes, done: Kerghan keeps relying on Tent's defaults, with no Apache configuration of its own.
4. **Fallback**, only if the check fails on 1.5.0: inside #622, mount a `tent.d/` drop-in in the standalone `tent` service that sets the safe format:

   ```apache
   ErrorLogFormat "[%{u}t] [%-m:%l] [pid %P:tid %{g}T] %7F: %E: [client\ %a] %M"
   ```

   Use `%{g}T`, not `%T`: on the image's prefork MPM, `%T` renders empty and breaks the line. A `tent.d/` drop-in loads last and wins over Tent's defaults.

The smoke check could not merge before something removed the suffix. On the 1.5.0 pin it is expected to pass.

**Rejected: ship the drop-in now on 1.4.0, remove it after the Tent release.** Moot now that 1.5.0 has shipped. It would also have broken, even temporarily, the #606 principle that standalone ships no Apache configuration of its own.

### Blocker handling

Resolved. darthjee/tent#356 closed on 2026-12-02 and shipped in Tent 1.5.0, and #633 bumped Kerghan to it. The fallback in Alternative solutions stays reserved for its single trigger: the error-log smoke check fails on 1.5.0.

### Pipeline readiness

- **Ready to plan and implement.** The plan has the facts it needed:
  - version `1.5.0`, with its digests already in `images`;
  - the `TENT_ERROR_LOG_FORMAT` variable (`safe` or `stock`);
  - the default `ErrorLogFormat`, which matches Backward compatibility item 1;
  - no other changes in the release.
- Safe to queue for autonomous fixing: the new smoke check is expected to pass on the 1.5.0 pin.

## Benefits

- Proves, and keeps proving, that standalone logs no longer record a `Referer` (OAuth `code`/`state`, reset tokens) from a request.
- The smoke test guards the guarantee against regressions in future Tent bumps.
- The docs stop describing a fixed leak as a known gap.
- Kerghan keeps relying on Tent's defaults instead of carrying its own Apache configuration.

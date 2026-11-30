# Standalone Plan: Standalone: prove and document the query-string-free Tent access log

Main plan: [plan.md](plan.md)

## Overview
Extend `standalone/scripts/smoke_test.sh` with access-log assertions that would fail if the standalone stack ever logged a query string, a `Referer` or a Basic password again. Document the resulting log shape and its known limits. No runtime file changes: `standalone/vault/docker-compose.yml`, the `logs` collector, `/vault/.env` and the Dockerfile stay as they are.

## Context
- Tent 1.4.0's default `safe` preset: `%h %l %u %t "%m %U %H" %>s %O %D "%{User-Agent}i"`. There is no query string and no `Referer`. The user agent is still logged, and so is `%u` (the Basic user name, an accepted residual).
- `tent.log` is the merged `docker logs -t` output of the `tent` container, so it holds both Apache **access** lines (stdout) and Apache **error** lines (stderr). Error lines carry a `[<module>:<level>]` tag (e.g. `[php:notice]`, `[core:error]`) and, under Apache's default `ErrorLogFormat`, still append `referer: <value>` until darthjee/tent#356 ships (#622). **Every negative assertion in this issue therefore runs on access-log lines only.**
- The backend's `RequestContextMiddleware` (`backend/src/core/request-context.middleware.ts`) logs `req.originalUrl.split('?')[0]` and no `Referer`. `/health.json` reaches the backend through Tent, so it is the backend probe.
- The smoke test already has `wait_for_log_line <file> <fixed string>` (polls ~10 s, `grep -qF`), `LOG_DIR` with `KERGHAN_FILE_LOGS=true`, and `RUN_ID`. It already polls `/health.json`, so a probe on that path needs a unique marker: the User-Agent `smoke-be-$RUN_ID`.

## Implementation Steps

### Step 1 — Smoke test: access-log assertions
In `standalone/scripts/smoke_test.sh`, right after the existing `log_path` request and `check_log_files` (before the collector-kill block), add an access-log check. Factor it as a function, e.g. `check_access_log_redaction`, next to `check_log_files`:

1. Request `"$BASE_URL$log_path?token=SMOKE_QUERY_$RUN_ID"` with `-H "Referer: https://smoke.test/secret?token=SMOKE_REF_$RUN_ID"` and `-u "smoke:SMOKE_PASS_$RUN_ID"` (`curl -s -o /dev/null ... || true`, like the existing probe). Use a distinct path for it, e.g. `log_path_q="/smoke-logs-query-$RUN_ID"`, so its access line is unambiguous.
2. Request `"$BASE_URL/health.json?token=SMOKE_BE_$RUN_ID"` with `-A "smoke-be-$RUN_ID"`.
3. Wait (`wait_for_log_line`) for `"GET $log_path_q HTTP/` in `tent.log`. That proves the path is logged and that no `?…` follows it. Then wait for the `/health.json` access line carrying `smoke-be-$RUN_ID`: poll for a line containing both `"GET /health.json HTTP/` and `smoke-be-$RUN_ID` (`wait_for_log_line` takes one fixed string, so either add a small two-string variant or grep the `smoke-be-$RUN_ID` lines and check one contains `"GET /health.json HTTP/`).
4. Select the access-log lines: `grep -vE '\[[a-z_0-9]+:[a-z]+\]'` on `tent.log`, which drops Apache error lines. Then assert with `grep -F` that none contains `SMOKE_QUERY_$RUN_ID`, `SMOKE_REF_$RUN_ID`, `SMOKE_PASS_$RUN_ID`, `SMOKE_BE_$RUN_ID` or `smoke.test`. Fail with a message naming the leaked marker. Do **not** assert anything about the user name `smoke` or the `%D` field: both are Tent-owned.
5. Wait for the backend `request` line for `/health.json` in `kerghan.log` (`wait_for_log_line "$LOG_DIR/kerghan.log" "/health.json"` is enough, because the backend logs it on every poll). Then assert `grep -F "SMOKE_BE_$RUN_ID"` finds nothing in `kerghan.log`.
6. Run the same access-line selection and negative assertions on `docker exec -w /vault "$CONTAINER" docker compose logs --no-color tent`. This is the path `kerghan compose logs tent` reads, and the existing collector-kill step already uses `docker exec -w /vault "$CONTAINER" docker compose ...`.

Keep the existing RFC 3339 / mode `600` / owner assertions unchanged. Update the header comment ("It also mounts a host directory ...") to mention that the access log is checked to hold no query string, `Referer` or Basic password, and that error-log lines are excluded until #622. Update the final `OK:` log line if it lists what was checked.

### Step 2 — Documentation
- `docs/agents/standalone/inner-stack.md`, under `### Log files`: add an **Access log shape** paragraph with the `safe` format line, an example line, and these points:
  - Tent ≥ 1.4.0 drops the query string and the `Referer`, and never logs the Basic password.
  - `safe` is the only access-log format in standalone: there is no `TENT_ACCESS_LOG_FORMAT` pass-through and no `tent.d/` mount, by design.
  - **Known gap:** Apache error-log lines in `tent.log` can still end with `referer: <value>` until #622 (darthjee/tent#356). #622 removes this note.
  - **Accepted residuals:** the HTTP Basic user name (`%u`; Kerghan never uses Basic auth), tokens in the path (no Kerghan route carries one) and `%h` (the client address, which is personal data).
  - **Lines logged before the upgrade:** an instance upgraded from Tent < 1.4.0 keeps its old `combined` lines (query strings included) in `tent.log` and `.log.1` to `.log.5` until rotation ages them out. Operators who had the OAuth/GitHub App integrations enabled can delete the old `tent.log*` files by hand.
  - `kerghan.log` never holds the query string, because the backend logs the path only.
  - External `combined` parsers pointed at `tent.log` must be adapted to the new field layout (`%D "<ua>"` replaces `"<referer>" "<ua>"`).
- `docs/agents/environment-variables/standalone.md`, in the `### Contract` table's **Excluded** row (or a sentence just below the table): `TENT_ACCESS_LOG_FORMAT` is a Tent-side variable that standalone deliberately does not expose. It is not on the allowlist and is not passed to the `tent` service, because its only use would be to turn the leak back on.
- `docs/agents/standalone/release-and-caveats.md`:
  - In the `## Testing` table's **Smoke-test it** row, extend the sentence on log checks: the access log holds no query string, `Referer` or Basic password (checked on `tent.log`, `kerghan.log` and `docker compose logs tent`); Apache error-log lines are excluded until #622.
  - Under `## Caveats`, add a short item pointing at the inner-stack **Access log shape** section (error-log gap and lines logged before the upgrade).

## Files to Change
- `standalone/scripts/smoke_test.sh` — new access-log redaction check (Step 1) and header-comment update.
- `docs/agents/standalone/inner-stack.md` — access-log shape, known gap, residuals, lines logged before the upgrade (Step 2).
- `docs/agents/environment-variables/standalone.md` — `TENT_ACCESS_LOG_FORMAT` not exposed (Step 2).
- `docs/agents/standalone/release-and-caveats.md` — Testing row and Caveats item (Step 2).

## CI Checks
- `standalone/scripts/smoke_test.sh`: `make standalone-smoke` locally (needs `--privileged` Docker support on the host). CI runs it only in the release job, on the published offline image with `SKIP_BUILD=true SMOKE_EXPECT_OFFLINE=true`. Run the offline variant locally too if the tarballs are available (`SMOKE_PRELOAD_DIR`).
- The script must stay `bash` 3.2-compatible (no `mapfile`, no `${var,,}`), in line with the rest of `standalone/`.

## Notes
- No runtime change and no new config key: `docker-compose.yml`, `collect.sh`, `/vault/.env` and the Dockerfile are untouched. The existing `/vault/.env` key assertion stays as is.
- The release notes for the standalone release that ships this (the GitHub release body, not a repo file) should announce the new access-line shape, that the old format can't be restored, and the note about lines logged before the upgrade. Flag it in the PR description so it is not forgotten at release time.
- Requires a `security` review (smoke assertions on credential leakage), and `cache` has nothing to do (no endpoint change).
- Error-log assertions belong to #622; the production frontend host belongs to #623. Neither is touched here.
- Risk: the error-line filter `\[[a-z_0-9]+:[a-z]+\]` depends on Apache's default `ErrorLogFormat`. #622 changes that format, so it must re-check the filter. Note that in a comment next to the filter.

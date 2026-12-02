# Add the error-log probe to the smoke test

Add a `check_error_log_redaction` function to `standalone/scripts/smoke_test.sh`, and call it right after `check_access_log_redaction` in the main flow. It runs in both the online and the offline modes; nothing is mode-specific.

**Probe request:** send it with curl and allow it to fail (`|| true`), like the access-log probe:

```bash
curl -s -o /dev/null --max-time 10 -X POST \
  -H "Referer: https://smoke.test/secret?token=SMOKE_ERR_REF_$RUN_ID" \
  "$BASE_URL/smoke-err-$RUN_ID?token=SMOKE_ERR_Q_$RUN_ID" || true
```

No standalone rule matches it, so Tent's `MissingRequestHandler` logs, at the default `LOG_LEVEL=debug`:
`[php:notice] … [DEBUG] [404] - no rules matched \xe2\x80\x94 method: POST, uri: /smoke-err-<id>`.

**Non-vacuous anchor:**
- Wait, using `poll_until` with a small helper, for a line of `$LOG_DIR/tent.log` that holds both `[DEBUG]` and `/smoke-err-$RUN_ID`, for example `grep -F -- "/smoke-err-$RUN_ID" | grep -qF -- '[DEBUG]'` over here-strings, not pipes, as the existing comment explains for `pipefail`.
- Fail with a clear message if it never appears.
- Match on the path only. Never match on the message text or the `—`, which Apache escapes to `\xe2\x80\x94`.

**Assertion:**
- For `tent.log` and for `docker compose logs --no-color tent` (fetched like `check_access_log_redaction` does), check every line, error lines included. Do not apply `access_lines` here.
- Fail if any line holds `SMOKE_ERR_REF_$RUN_ID`, `SMOKE_ERR_Q_$RUN_ID` or `smoke.test`.
- Also require that the compose output holds the anchor line, so that check is not vacuous either.

**Fragility comment** above the function: the probe stops producing a line if standalone ever sets `LOG_LEVEL` above debug for Tent, or if a Kerghan rule starts matching non-GET requests to arbitrary paths. State that `TENT_ERROR_LOG_FORMAT=stock` makes this check fail, which is how it was shown to bite.

**Comment updates in the same file:**
- Header: replace "Apache error-log lines are excluded from these checks until #622." with a sentence describing the new check, roughly: "It also checks that Apache error-log lines (Tent's own messages included), in tent.log and in `docker compose logs tent`, hold neither a request's Referer nor its query string."
- `access_lines`:
  - Drop "(excluded until #622)" and the "#622 changes that format, so it must re-check this filter" sentence.
  - Say instead that the filter relies on the `[<module>:<level>]` tag, which both Apache's stock format and Tent's safe error-log format (Tent 1.5.0+) keep.
  - Note that error lines are checked separately by `check_error_log_redaction`.
- Final `OK:` log line: mention the error log, for example "…keeps query strings, Referer and Basic passwords out of the access logs, and Referer and query strings out of the error log, …".

## Files to Change
- `standalone/scripts/smoke_test.sh` — new `check_error_log_redaction` (plus a small line-matching helper if useful), a call after `check_access_log_redaction`, updated header, `access_lines` comment and final `OK:` line.

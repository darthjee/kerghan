# Plan: Standalone: stop the Tent error log from recording the Referer

Issue: [622-standalone-stop-the-tent-error-log-from-recording-the-referer.md](../../issues/622-standalone-stop-the-tent-error-log-from-recording-the-referer.md)

## Overview

Add an error-log redaction check to the standalone smoke test, and update the smoke script comments and the standalone docs so that none of them describes the error-log `Referer` leak as pending. The Tent bump to 1.5.0 and the vendored Tent docs refresh were already done in #633, so they are not part of this plan.

## Context

- Tent 1.5.0's default error-log format is `safe`: `[%{u}t] [%-m:%l] [pid %P:tid %{g}T] %7F: %E: [client\ %a] %M`, Apache's stock layout without the `, referer: <value>` suffix. `TENT_ERROR_LOG_FORMAT=stock` restores the suffix. See `docs/agents/external/tent/reference.md`, "Error log".
- The standalone `tent` service (`standalone/vault/docker-compose.yml`) passes neither `TENT_ACCESS_LOG_FORMAT` nor `TENT_ERROR_LOG_FORMAT` and mounts no `tent.d/` drop-in. This stays true.
- `smoke_test.sh` already has the access-log probe (`check_access_log_redaction`), with helpers to reuse: `poll_until`, `has_log_line`, `wait_for_log_line`, the `$LOG_DIR/tent.log` collector file, and `docker compose logs --no-color tent` run through `docker exec -w /vault`. Its `access_lines` filter drops error lines by their `[<module>:<level>]` tag, which the safe format keeps (`[%-m:%l]`).
- The smoke test runs only by hand (`make standalone-smoke`, or the script with `SMOKE_EXPECT_OFFLINE=true` for the offline image), because it needs `--privileged`. It has no CI job.

## Steps

- [01 — Add the error-log probe to the smoke test](standalone/01-smoke-test-error-log-probe.md)
- [02 — Retire the #622 notes in the standalone docs](standalone/02-docs.md)
- [03 — Verify: run online, offline, and with the stock format](standalone/03-verify.md)

## CI Checks

- `standalone/`: `docker-compose run --rm standalone_tests` and `docker-compose run --rm standalone_tests_bash32` (CI jobs: `standalone_tests`, `standalone_tests_bash32`). The bats suite does not run the smoke test, but it must stay green.
- `images` pins: `docker-compose run --rm scripts_tests` (CI job: `scripts_tests`, which ends with the offline pin check).
- Syntax check of the edited script: `bash -n standalone/scripts/smoke_test.sh`, run inside a container (for example the `standalone_tests` image). The repo has no shellcheck job.
- The smoke test itself is manual: `make standalone-smoke`, plus an offline run (step 03).

## Notes

- **Fallback (issue, Alternative solutions):** only if the new check fails on 1.5.0, mount a read-only `tent.d/` drop-in in the standalone `tent` service that sets the safe `ErrorLogFormat`. In that case, also add the drop-in's description to `inner-stack.md`, and flag it for the `security` review. This is not expected to happen.
- **Required review:** `security`. It checks that `TENT_ERROR_LOG_FORMAT` reaches neither the allowlist nor the `tent` service, that the `tent`/`tent-test` digests in `images` are the official 1.5.0 ones, that the new assertion is non-vacuous (the step 03 stock-format run), and that the documented residuals are accurate.
- **Scope:** do not touch `images`, `scripts/bump_tent.sh`, `docs/agents/external/tent/reference.md` or production (#633 handled the bump, and production does not run the image).

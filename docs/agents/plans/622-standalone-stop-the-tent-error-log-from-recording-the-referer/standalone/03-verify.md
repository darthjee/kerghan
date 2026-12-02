# Verify: run online, offline, and with the stock format

Prove the check passes on Tent 1.5.0 and bites when the leak is back. Record all three results in the PR description.

1. **Pin sanity:** `scripts/bump_tent.sh --check` passes (run it as CI does: in the `scripts_tests` container, `docker-compose run --rm scripts_tests`, or the documented equivalent). Confirm `grep -rn "tent:1.4.0\|tent-test:1.4.0"` finds no live pin or doc mention outside history notes.
2. **Online run:** `make standalone-smoke` passes, including the new `check_error_log_redaction`.
3. **Offline run:** build the `standalone-offline` target and run the script with `SKIP_BUILD=true SMOKE_EXPECT_OFFLINE=true IMAGE=<offline tag>`. It passes.
4. **Proof it bites (one-off, not committed):**
   - Temporarily add `TENT_ERROR_LOG_FORMAT: stock` to the `tent` service's `environment:` in `standalone/vault/docker-compose.yml`.
   - Build, then run the online smoke test. It must fail in `check_error_log_redaction` with a leaked `smoke.test`, `SMOKE_ERR_REF_…` or `SMOKE_ERR_Q_…` marker, because the line ends with `, referer: https://smoke.test/…`. It must not fail on the anchor wait.
   - Revert the edit, and check with `git diff` that `docker-compose.yml` is unchanged.
5. **If step 2 or 3 fails** because the suffix is still present on 1.5.0, apply the fallback in the issue's Alternative solutions: a read-only `tent.d/` drop-in that sets the safe `ErrorLogFormat`. Document it in `inner-stack.md`, and flag it for the `security` review. Do not apply the fallback for any other kind of failure.

The smoke test needs `--privileged` support on the host Docker. If the implementing environment cannot run it, say so explicitly in the PR, and leave steps 2–4 as a checklist for the reviewer instead of claiming they passed.

## Files to Change
- None committed. Step 4 makes a temporary, reverted edit to `standalone/vault/docker-compose.yml`.

# Smoke test

In `standalone/scripts/smoke_test.sh`:

- `check_vault_env`:
  - the allowlist becomes `TENT_IMAGE|KERGHAN_IMAGE|LOGS_IMAGE|MYSQL_IMAGE|MYSQL_LEGACY_IMAGE`;
  - require `KERGHAN_IMAGE` to be `darthjee/kerghan:<tag>` with an optional `@sha256:<64 hex>`, where `<tag>` equals the script's `KERGHAN_VERSION`;
  - in the offline variant (`SMOKE_EXPECT_OFFLINE=true`), require that there's no digest.
- Version check: take the expected version from the tag of `KERGHAN_IMAGE` (`ref` without the digest, after the last `:`), not from `KERGHAN_VERSION` in `/vault/.env`.
- `check_offline`: check the inner daemon has `$(vault_env_value KERGHAN_IMAGE)`. It's equal to `darthjee/kerghan:$KERGHAN_VERSION` offline.
- Online `check_repo_digests`:
  - when `KERGHAN_IMAGE` carries a digest, check that the `kerghan` service runs `darthjee/kerghan@<digest>`;
  - add a helper next to `check_repo_digest` that takes the reference from `/vault/.env`, because `darthjee/kerghan` isn't in `images`;
  - when there's no digest (a local unpinned build), skip that check and log it.
- Update the header comment: `/vault/.env` holds the five `*_IMAGE` keys.

## Files to Change
- `standalone/scripts/smoke_test.sh`: `check_vault_env`, version check, `check_offline`, online repo-digest check, header

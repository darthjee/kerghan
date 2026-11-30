# Smoke test asserts pinned references

In `standalone/scripts/smoke_test.sh`:

- **Pinned `alpine`.** `docker run --rm alpine:3 ...` uses the `alpine` value from `images`, as a literal maintained by `bump_image.sh`.
- **`/vault/.env` allowlist.** Accept exactly `TENT_IMAGE`, `KERGHAN_VERSION`, `LOGS_IMAGE`, `MYSQL_IMAGE` and `MYSQL_LEGACY_IMAGE`.
- **Online** (`SMOKE_EXPECT_OFFLINE` not `true`): each `*_IMAGE` matches `^[^@ ]+:[^@ ]+@sha256:[0-9a-f]{64}$` and **equals** its `images` value (`tent`, `docker-cli`, `mysql`, `mysql-legacy`; read `images` from the repository checkout the smoke test runs in). This replaces today's `TENT_IMAGE=darthjee/tent:X.Y.Z$` regex.
- **Offline:** each `*_IMAGE` is tag-only (no `@`) and equals its `images` value with the digest stripped.
- **Online, after boot (RepoDigests).** For the running inner `mysql`, `tent` and `logs` containers (via `docker exec "$CONTAINER" docker inspect ...`), assert that the image's `RepoDigests` contains `<repo>@<pinned index digest>`, proving the pinned bytes run. Skip this for the offline variant, where `docker load` does not keep RepoDigests.
- Keep the existing offline preload checks (`check_offline`); adjust them where they compare `TENT_IMAGE`/`LOGS_IMAGE` to tag shapes.

## Files to Change

- `standalone/scripts/smoke_test.sh` — pinned `alpine`, `.env` allowlist and shapes for each variant, RepoDigests assertion.

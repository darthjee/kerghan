# Standalone Dockerfile writes `/vault/.env` from `images`

In `dockerfiles/kerghan_standalone/Dockerfile`:

- **Online stage.** `FROM darthjee/vault:0.4.0 AS standalone` becomes `FROM <vault value from images> AS standalone`. Write the literal, which `bump_image.sh` maintains.
- **`/vault/.env` step.** Bind-mount `images` (as `version` is mounted today; no layer keeps the file) and read the `tent`, `docker-cli`, `mysql` and `mysql-legacy` values, failing the build when any of them is missing or empty. Write:

  ```text
  TENT_IMAGE=<tent>
  KERGHAN_VERSION=<KERGHAN_VERSION>
  LOGS_IMAGE=<docker-cli>
  MYSQL_IMAGE=<mysql>
  MYSQL_LEGACY_IMAGE=<mysql-legacy>
  ```

  This removes the literal `docker:27.5.1-cli` and the `tent=` read from `version`. Drop the `version` bind mount if nothing else in the stage needs it.
- **`standalone-offline` stage.** After the `COPY` of the tarballs, rewrite the inherited `/vault/.env`, stripping the digest suffix from every value, e.g. `sed -i -E 's/@sha256:[0-9a-f]{64}$//' /vault/.env`. Fail if any `@sha256:` remains.
- Update the stage comments: the source is `images`; the offline image references plain tags matching its tarballs; the per-architecture tarball list now names the `images` keys.

## Files to Change

- `dockerfiles/kerghan_standalone/Dockerfile` — pinned `vault` `FROM`, `.env` from `images` (online), stripped `.env` (offline).

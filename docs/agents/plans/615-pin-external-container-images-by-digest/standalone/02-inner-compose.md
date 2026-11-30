# Inner compose uses MySQL image variables; pin helper compose

- **`standalone/vault/docker-compose.yml`:**
  - `mysql` uses `image: ${MYSQL_IMAGE}` and `mysql-legacy` uses `image: ${MYSQL_LEGACY_IMAGE}`, replacing the hard-coded `mysql:8.4.11` and `mysql:9.3.0`.
  - Update the header: `/vault/.env` provides `TENT_IMAGE`, `KERGHAN_VERSION`, `LOGS_IMAGE`, `MYSQL_IMAGE` and `MYSQL_LEGACY_IMAGE`, with digest references online and plain tags offline.
  - Amend the "fixed values are literals" allowlist note: image variables are the documented exception that a `kerghan.env` override can change, at the user's own responsibility, running an unpinned image.
- **`standalone/scripts/verify_client_ip/docker-compose.yml`:** `traefik/whoami:v1.10.3` becomes the `whoami` value from `images`.
- **Client tests:** check `standalone/test/` (e.g. `mysql_migration.bats`, `helpers/setup.bash`) for assertions that hard-code `mysql:8.4.11`/`mysql:9.3.0` or the inner compose's image lines, and update them.

## Files to Change

- `standalone/vault/docker-compose.yml` — MySQL image variables and the header.
- `standalone/scripts/verify_client_ip/docker-compose.yml` — pinned `whoami`.
- `standalone/test/*` — only where they assert the old literals.

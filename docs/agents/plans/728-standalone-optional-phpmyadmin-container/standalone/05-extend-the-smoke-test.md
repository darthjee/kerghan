# Extend the smoke test

- `check_vault_env`: allow `PHPMYADMIN_IMAGE` and compare it with the `phpmyadmin` pin. Update the header, which says `/vault/.env` holds five variables.
- **Default run, both variants:** no `phpmyadmin` container exists, and its image is not in the inner daemon. Generalize `check_legacy_not_pulled`.
- **Online only, after the existing checks, with the same data volume:**
  1. Stop and recreate the container with `COMPOSE_PROFILES=phpmyadmin` and a second published port (`SMOKE_PHPMYADMIN_PORT`, default `3081`, bound to `127.0.0.1`).
  2. Wait for the login page, and check that `/health.json` still answers and that the container runs the pinned digest.
  3. Log in over HTTP with a cookie jar and the page's token: `kerghan` succeeds and `root`, with the same correct password, is refused.
  4. Stop the phpMyAdmin container and check that `/health.json` still answers.
  5. Recreate without the profile: the container is gone, the port is closed and the marker row is still there.
- Skip the online-only part with `SMOKE_EXPECT_OFFLINE=true`.

## Files to Change

- `standalone/scripts/smoke_test.sh` — the checks above and the header

# Run the smoke test with a generated password

`standalone/scripts/smoke_test.sh` starts the container without `KERGHAN_MYSQL_PASSWORD`, so it only covers the default.

- Generate a 48-character hex password next to the other test secrets, in the same pinned `alpine` container, and export it. Keep a value the caller already set.
- Pass `-e KERGHAN_MYSQL_PASSWORD` in `start_container`, which `recreate_container` also uses.
- `inner_mysql` and `check_phpmyadmin` already read the variable, so the backend, MySQL and the phpMyAdmin login are all checked with it.

The default fallback is still used by existing installations, and the bats suite does not start the stack. Add a bats check that `standalone/vault/docker-compose.yml` keeps `${KERGHAN_MYSQL_PASSWORD:-kerghan}` for `mysql`, `mysql-legacy` and `kerghan`.

## Files to Change
- `standalone/scripts/smoke_test.sh` — generate and pass the password
- `standalone/test/secrets.bats` — the fallback check

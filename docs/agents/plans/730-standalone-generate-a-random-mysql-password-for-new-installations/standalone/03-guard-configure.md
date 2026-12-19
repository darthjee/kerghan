# Guard the key in configure

- **`--unset KERGHAN_MYSQL_PASSWORD` is refused** in `batch_validate`, exit `1`, nothing written. Give it its own message: without the line the stack falls back to the default password, which may not match the database. The hint says to set the value the database uses. The message for `DEFAULT_ENV_KEYS` does not apply, since `update-env` never generates this key.
- **Changing it while the data volume exists is allowed, with a warning** that the database keeps its current password until it is also changed inside MySQL, and a hint to `docs/agents/standalone/phpmyadmin.md`. Print it only when the effective value changes: setting `kerghan` when there is no line, or an empty one, changes nothing. `BATCH_OLD` is masked, so compare the effective value read before `batch_apply`.
- `volume_exists` is only called for this key, so other `configure` calls still make no Docker call. Update the "only Docker call" comments on `batch_validate` and `cmd_configure`.
- No wizard question and no completion change: `--unset` completion does not offer this key today.

Tests:

- the unset is refused with and without a line for the key, and the file is unchanged;
- the warning appears for a changed value with a volume, and not without a volume, for an unchanged value, or for another key;
- neither the old nor the new value is printed;
- the documented sequence in `phpmyadmin.md` (SQL first, then `configure KERGHAN_MYSQL_PASSWORD=-`) still exits `0`;
- the existing no-Docker-call test in `configure_security.bats` still passes.

## Files to Change
- `standalone/bin/kerghan` — `batch_validate`, `cmd_configure`, comments
- `standalone/test/configure_security.bats` — the cases above
- `standalone/test/phpmyadmin.bats` — adjust any case that unsets the key

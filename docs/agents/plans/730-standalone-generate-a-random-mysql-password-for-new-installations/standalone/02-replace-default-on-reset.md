# Replace a default password on reset

In `cmd_reset`, after the volume step, replace a default database password.

- **Volume confirmed gone:** either `docker volume rm` succeeded, or, when `docker volume inspect` found nothing, `docker volume ls -q` succeeds and does not list `$VOLUME`. A failed `inspect` alone is not a confirmation, because it also fails when Docker does. When it is not confirmed, leave the password alone and warn.
- **What counts as default** (from `read_env_file`, where the last line wins): no line, an empty value, or `kerghan`. A bare `KERGHAN_MYSQL_PASSWORD` line takes its value from the environment, so leave it alone. Do not use `mysql_password_is_default` here: it treats a bare line as the default.
- **Missing `kerghan.env`:** do nothing; the next `up` generates it.
- **Writing:** generate with `default_env_value`, then reuse the batch writer (`batch_reset`, `batch_add set`, `batch_apply`), which is atomic, keeps mode `600`, writes through symlinks and collapses repeated lines. Do not print a change list.
- **Failure** (`openssl` or the write): warn that the password was not changed and exit `0`. The data is wiped, and the old value works on the new volume.
- **Message:** keep `Kerghan data wiped; <file> was kept.` when nothing changed. Otherwise say that the file was kept and a new database password was generated in it. Never print the value.

Tests in `reset.bats`:

- a missing, empty and `kerghan` value are each replaced, with every other line unchanged;
- a custom value, a bare line and a missing file are left alone;
- repeated lines: the last one decides;
- a declined reset changes nothing;
- a missing volume is confirmed through `docker volume ls`, and a failing `ls` leaves the file unchanged with a warning;
- a failed write (`stubs/mv`, `STUB_MV_FAIL`) leaves the file unchanged, warns and exits `0`;
- the value is never printed.

The existing "keeps kerghan.env" test compares the whole file with no password line: give it a custom password. The `docker` stub needs a top-level `volume ls` (listing the volume when `STUB_VOLUME_EXISTS=1`) and a variable to make it fail, which `helpers/setup.bash` unsets.

## Files to Change
- `standalone/bin/kerghan` — `cmd_reset` and a helper for the replacement
- `standalone/test/reset.bats` — the cases above
- `standalone/test/stubs/docker`, `standalone/test/helpers/setup.bash` — `docker volume ls`

# Generate the password in a new kerghan.env

- Add a constant next to `DEFAULT_ENV_KEYS`, for example `NEW_FILE_ENV_KEYS="KERGHAN_MYSQL_PASSWORD"`: keys that only a new file gets. Its comment says why they are separate: the value must match the data volume, so `update-env` must never add it.
- `default_env_value`: `KERGHAN_MYSQL_PASSWORD` shares the `openssl rand -hex 24` branch.
- `ensure_env_file`: generate `$DEFAULT_ENV_KEYS $NEW_FILE_ENV_KEYS`, in that order, so the existing lines keep their order and the new key is last. Extend the "Generated secrets" message to say the file also holds the database password.
- Do not change `add_missing_env_keys`: it keeps looping over `DEFAULT_ENV_KEYS` only, which covers both `update-env` and `update --finish`.
- Update the comments that describe the key as not generated (`DEFAULT_ENV_KEYS`, `SECRET_KEYS`, `ensure_env_file`).

Tests:

- `secrets.bats`: the first `up` writes a 48-character hex password, different from the admin one, with mode `600`, and the output does not contain it. The `openssl` call count becomes 4. The admin password stays the third value.
- `configure` and the wizard creating the file also write the key. `configure KERGHAN_MYSQL_PASSWORD=...` on a missing file leaves exactly one line, with the given value.
- `update_env.bats` and `update.bats`: the key is never added, with and without a data volume.
- `phpmyadmin.bats`: a first `up` with a non-loopback `phpmyadmin-bind` does not print the "publicly known" warning.

## Files to Change
- `standalone/bin/kerghan` — the new list, `default_env_value`, `ensure_env_file`, comments
- `standalone/test/secrets.bats` — new cases and the call count
- `standalone/test/configure_files.bats`, `standalone/test/wizard.bats` — file creation
- `standalone/test/update_env.bats`, `standalone/test/update.bats` — the key is never added
- `standalone/test/phpmyadmin.bats` — no default-password warning on a new installation

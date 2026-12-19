# Issue: Standalone: generate a random MySQL password for new installations

## Description

Generate a random MySQL password for new standalone installations, stored in `~/.kerghan/kerghan.env` as `KERGHAN_MYSQL_PASSWORD`, like the other secrets the `kerghan` client already generates.

## Problem

Every standalone installation uses the publicly known MySQL password `kerghan` unless the owner sets another one. MySQL is not published, so the exposure is limited, but the optional phpMyAdmin (#728) can be opened to other machines with only a warning.

## Expected Behavior

- A new installation gets its own random MySQL password.
- Existing installations keep working with the password they already have.
- An existing installation that still uses the default password gets a random one when its data is wiped with `kerghan reset`.

## Constraints

- MySQL sets its password when the data volume is created. Adding or changing the value in `kerghan.env` while a volume exists breaks the backend's database connection.
- `DEFAULT_ENV_KEYS` is shared by new installations and `kerghan update-env` (also run by `kerghan update`), which adds missing keys to an existing `kerghan.env`.
- `KERGHAN_MYSQL_PASSWORD` is already in `SECRET_KEYS`, so `kerghan configure` already masks it.

## Solution

### New installations

- `ensure_env_file` writes `KERGHAN_MYSQL_PASSWORD` with the other generated values. It is the only place that creates `kerghan.env` (for `up`, `configure` and the wizard), and all three refuse to run when the file is missing but the data volume exists.
- The value comes from `openssl rand -hex 24`, as the admin password does: 192 bits, and no characters that need quoting in SQL, the shell or the env file.
- Keep the key out of `DEFAULT_ENV_KEYS`. Use a separate list of keys that only a new file gets, with the value produced by `default_env_value`.
- The "Generated secrets" message also says that the file holds the database password. The value is never printed.

### `update-env` and `update`

They never add `KERGHAN_MYSQL_PASSWORD`, whether or not a data volume exists.

### `reset`

- After the data volume is gone, replace the password with a random one if it is the default: no line, a blank value, or `kerghan` (the `mysql_password_is_default` rule).
- Keep any other value, including one generated earlier.
- Leave a bare `KERGHAN_MYSQL_PASSWORD` line alone: its value comes from the environment. `mysql_password_is_default` does not recognise this case today.
- Only do this once the volume is confirmed gone. `volume_exists` is also false when the Docker call itself fails, which is not a confirmation.
- If generating or writing the value fails, warn and leave the file unchanged. The reset itself succeeded, and the old value works on the new volume.
- The final message says when a new database password was generated, without printing it.

### `configure`

- `--unset KERGHAN_MYSQL_PASSWORD` is refused: it would fall back to `kerghan` and no longer match the database. The hint says to set the value the database uses instead. This changes the documented behavior, which allows it.
- Changing the value while the data volume exists is allowed, with a warning that MySQL's own password must be changed too and a pointer to the documented steps. It is not refused, because those steps end with this command.
- The wizard does not ask for the database password.

## Edge Cases

- **Password set with `configure` before the first `up`:** the file is created with a generated value, then the given value replaces it. One line remains.
- **`openssl` fails on a new installation:** no file is written, as today.
- **First `up` fails after `kerghan.env` is written:** the next `up` uses the same password.
- **An older `kerghan.env` restored without its data volume:** `up` does not modify an existing file, so the new volume uses the password in the file, or the default when it has none. `kerghan reset` then generates one.

## Backward Compatibility

- The `${KERGHAN_MYSQL_PASSWORD:-kerghan}` fallbacks in `standalone/vault/docker-compose.yml` stay: existing installations with no such line depend on them.
- Older clients and images keep working with a generated password: the standalone compose file has read `KERGHAN_MYSQL_PASSWORD` since its first version.
- The phpMyAdmin default-password warning stays for existing installations, and no longer appears for new ones.

## Security

- `kerghan` and `root` keep sharing one value. Splitting them is a separate change.
- The generated value never appears in output, errors or the process list of the client.

## Testing

- **Bats:**
  - a new file gets the key, with mode `600` and the value never printed, through `up`, `configure` and the wizard;
  - `update-env` and `update --finish` never add it;
  - `reset` with a missing, blank, `kerghan`, custom and bare value, a declined reset, a missing volume, a failed Docker check and a failed write;
  - `configure` refuses the unset, and warns on a change only when the volume exists.
- **Existing tests to adjust:** the `openssl` call counts in `secrets.bats`, and the `reset.bats` test that expects `kerghan.env` to be unchanged.
- **Smoke test:** `standalone/scripts/smoke_test.sh` generates a password and passes it to the container, so the backend, MySQL and phpMyAdmin are checked with a non-default value.
- New fixture passwords may need entries in `.gitguardian.yaml`.

## Documentation

Update `docs/agents/standalone/` (`client.md`, `client-config/security.md`, `client-config/files.md`, `phpmyadmin.md`, `release-and-caveats.md`), `docs/agents/environment-variables/standalone.md` and the phpMyAdmin comments in `standalone/config.example`.

## Out of Scope

- A command to change the password of an existing installation. The manual steps in `docs/agents/standalone/phpmyadmin.md` remain the way to do it.
- Separate passwords for `kerghan` and `root`.
- The development stack, CI and production.

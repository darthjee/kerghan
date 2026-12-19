# Client config: security

Part of [Client config](../client-config.md).

`kerghan.env` holds the instance's secrets and is the **source of truth for the default user**:
on every boot the backend creates or synchronizes that user from it, and a password change
revokes the user's sessions (see
[Default user: boot sync](../../modules/auth/default-user/configuration.md#boot-sync)). So writing
`KERGHAN_DEFAULT_USER_PASSWORD` rotates the admin password on the next boot, and writing the two
secrets changes keys the stored data depends on.

### Masking

Secret keys: `KERGHAN_DEFAULT_USER_PASSWORD`, `KERGHAN_SECRET_KEY`, `KERGHAN_INTEGRATIONS_KEY` and
`KERGHAN_MYSQL_PASSWORD`. The last one is generated only in a new `kerghan.env` (never added by
`update-env`), needs no `--force` and cannot be `--unset`; it is masked.

- **Listing:** a set secret shows `********` in the value column (the source still says `file`);
  an unset one shows `—` / `not set`, as any env key.
- **Single read:** a set secret prints `******** (set)`; an unset one an empty line.
- **`--show-secrets`** unmasks the secrets (configure only; the wizard never shows them).
- **Change list** (configure output and wizard summary): a secret prints `<KEY>: changed`
  (`<KEY>: changed (generated)` for a wizard-generated password), never `old -> new`, and never
  the value. `--unset` is refused for all four ([Values](files.md#values) case 10).
- Secrets never appear in an error or warning message, including validation errors (the
  password-length error names the key and the minimum, not the value).

### Inline secrets

`kerghan configure KEY=value` works for a secret key, but prints a hint on stderr that the value
may be kept in the shell history and visible in `ps`, and that `KEY=-` reads it hidden instead
(see [`KEY=-`](configure.md#key-)). The hint never stops the write.

### Changing the secrets

`KERGHAN_SECRET_KEY` and `KERGHAN_INTEGRATIONS_KEY` are only written with `--force` (configure);
the wizard never asks for them. Without `--force` the write is refused (exit `1`) and nothing in
the call is written.

With `--force`, before writing, a warning on stderr says that changing them logs everyone out
(`KERGHAN_SECRET_KEY` signs every access token) and makes stored integration credentials
unreadable (`KERGHAN_INTEGRATIONS_KEY` encrypts them, see
[integrations](../../modules/integrations.md)), and to back up `kerghan.env` first. Then:

- **On a TTY:** asks `Continue? [y/N]` on stderr; anything but `y` / `yes` exits `1` and writes
  nothing.
- **Without a TTY:** `--force` alone is enough; the warning is still printed.

### The MySQL password

`KERGHAN_MYSQL_PASSWORD` is the password MySQL fixed when the data volume was created. Setting it
needs no `--force`, but:

- `--unset KERGHAN_MYSQL_PASSWORD` is refused (exit `1`, nothing written): without the line the
  stack falls back to `kerghan`, which may not match the database. The hint says to set the value
  the database uses instead.
- Changing it while the data volume exists prints a warning on stderr (before the write) that the
  database keeps its current password until it is also changed inside MySQL, with a hint to the
  [documented steps](../phpmyadmin.md#using-it-safely), which end with this command. The write is
  not refused. The warning is printed only when the effective value changes (no line or an empty
  one counts as `kerghan`, so setting `kerghan` there changes nothing), and the check
  (`warn_mysql_password_change`) is the only Docker call `configure` makes for this key. Neither
  the old nor the new value is printed.
- The wizard never asks for it.

### Cross-key warnings

Checked on the values after the write (file values plus the ones the call set), printed on stderr
after the apply hint; they never stop the write:

- **`auto-login` on with a non-loopback `bind`** (outside `127.0.0.0/8`): the same warning and
  hint `up` prints (anyone who can reach the port is logged in as admin; use
  `kerghan up --no-auto-login` or set `bind=127.0.0.1`).
- **`auto-login` on with a loopback `bind` and an `https` `FRONTEND_BASE_URL`:** the
  auto-login-behind-a-proxy warning `up` prints (`proxy_auto_login_warning`, see
  [https.md](../https.md)). `configure` never prints the plain-HTTP hint.
- **`auto-login=true` without default-user credentials** (`auto-login=true` is set in
  `config`, `kerghan.env` exists and lacks a value for `KERGHAN_DEFAULT_USER_USERNAME`,
  `KERGHAN_DEFAULT_USER_EMAIL` or `KERGHAN_DEFAULT_USER_PASSWORD`): a warning that `kerghan up`
  will fail, with the `kerghan update-env` hint `up` gives. Not printed when the same call sets
  the missing ones.

### Password change

When `KERGHAN_DEFAULT_USER_PASSWORD` changes, the apply hint adds a note: on the next boot the
admin password changes and the default user's existing sessions are revoked (logged-in browsers
must log in again, or are logged in again automatically when auto-login is on).

### File safety

- The `kerghan.env` temp file is created under umask `077`, so it is mode `600` before it holds
  any value and before the rename; the result stays `600`.
- The temp file lives in the same directory as its target (the symlink target, for a symlink),
  so the rename is atomic and never crosses file systems.
- A failed write removes the temp file; no partial file is left with secrets in it.

### Docker footprint

Neither command starts, stops or inspects a container, and neither calls `vault`. The only Docker
call is the read-only volume check of [Missing files](files.md#missing-files) case 3, made only when
`kerghan.env` is missing and the call writes an env key (or the wizard starts).

### Required tests

Covered by `standalone/test/configure_security.bats` (wizard-specific cases in `wizard.bats`):

- The listing masks the password and the secrets; the single read prints `******** (set)`;
  `--show-secrets` shows the values.
- Setting the password prints `KERGHAN_DEFAULT_USER_PASSWORD: changed` and never the old or new
  value on stdout or stderr; a password-length error does not contain the value.
- `KERGHAN_DEFAULT_USER_PASSWORD=value` prints the `KEY=-` hint and still writes.
- `KERGHAN_SECRET_KEY=x`: without `--force` exits `1` and writes nothing; with `--force` and no
  TTY warns and writes; with `KERGHAN_ASSUME_TTY=true`, `n` exits `1` and writes nothing, `y`
  writes.
- `auto-login=true bind=0.0.0.0` writes both and prints `up`'s non-loopback warning.
- `auto-login=true` without the default user warns that `up` will fail; with the three
  credentials in the same call it does not.
- A password change adds the sessions-revoked note.
- The written `kerghan.env` is mode `600`; a write failing after the temp file is created leaves
  no temp file.
- With `kerghan.env` present, neither command calls `docker` or `vault`.

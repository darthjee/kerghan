# Standalone: phpMyAdmin

Part of [Standalone Distribution](../standalone.md). The optional phpMyAdmin container: what it is
for, how the client turns it on, how to use it safely and how it is tested. The code is the
`phpmyadmin` service of `standalone/vault/docker-compose.yml`, the `phpmyadmin` settings and flags
of `standalone/bin/kerghan`, and `standalone/vault/phpmyadmin/kerghan.php`.

## What it is for

Some changes can only be made directly in the database, and this gives the owner general data
access to inspect and change it. Making a user an admin is not one of them: use
[`kerghan make-admin`](client.md#make-admin) (see
[First admin](../modules/auth/admin-and-events.md#admin-authorization)). MySQL is internal to the
Vault container and never published, so without this the owner has to run SQL through nested
containers.

phpMyAdmin is **off by default**: with it off, no container is created, no port is published and
no image is downloaded.

## Settings

| Key | Values | Default | Overridden by |
|---|---|---|---|
| `phpmyadmin` | `true` \| `false` | `false` | `kerghan up --phpmyadmin` / `--no-phpmyadmin` (that run only) |
| `phpmyadmin-port` | 1-65535 | `3050` | none |
| `phpmyadmin-bind` | an IPv4 address | `127.0.0.1` | none |

- All three work in `~/.kerghan/config`, `kerghan configure`, `kerghan wizard` and bash completion.
  The wizard asks for `phpmyadmin` only with `--advanced`, and for the port and bind only when it is
  on (an invalid line is asked anyway, so the write cannot fail).
- `--phpmyadmin` and `--no-phpmyadmin` follow `--[no-]auto-login`: flag, then config, then
  default. Nothing is written to the config, so the next plain `kerghan up` goes back to the
  configured value (and turns phpMyAdmin off again if only the flag had it on).
- Changing `phpmyadmin`, or `phpmyadmin-port` / `phpmyadmin-bind` while it is on, recreates the
  instance on the next `kerghan up`, keeping the data volume. The reasons printed are
  `turning phpMyAdmin on`, `turning phpMyAdmin off`, `moving phpMyAdmin to <address>` and
  `phpMyAdmin state unknown; recreating...` (an inspect failure always recreates, so it is never
  left on by mistake).
- `kerghan up` prints `phpMyAdmin is at http://<bind>:<port>` next to Kerghan's URL, in the started
  and in the "already running" messages.
- `kerghan down` and `kerghan reset` remove the container too.

## How it runs

- The inner service `phpmyadmin` (image `${PHPMYADMIN_IMAGE}`, `phpmyadmin:5.2.3` pinned by digest in
  the root `images` file) has the Compose profile `phpmyadmin`, `restart: "no"`, publishes `8081:80`
  inside Vault and depends only on `mysql` being healthy. Nothing depends on it, so Kerghan keeps
  working if it fails.
- When on, the client passes `-e COMPOSE_PROFILES=phpmyadmin` and a second
  `-p <phpmyadmin-bind>:<phpmyadmin-port>:8081` to `vault up`. When off it passes neither.
  `COMPOSE_PROFILES` is client-managed: a `kerghan.env` that sets it is refused.
- `PMA_HOST=mysql` and `PMA_PORT=3306` are fixed literals. No `PMA_USER` or `PMA_PASSWORD` is set,
  so the image shows its login page (cookie authentication) and the MySQL credentials never reach
  the container.
- The MySQL `root` account is refused, whatever the bind: the file
  `standalone/vault/phpmyadmin/kerghan.php` (mounted read-only into `/etc/phpmyadmin/conf.d`, which
  the image's `config.inc.php` includes) sets `AllowRoot` to `false`. Log in as `kerghan`, which
  has full access to the `kerghan` database. `root` stays available through
  `kerghan compose exec mysql mysql -uroot -p`.
- **Online variant only.** The offline image does not bundle phpMyAdmin (about 206 MB compressed,
  and the offline variant stores image data twice and loads every tarball on each start). With
  phpMyAdmin on and the offline variant (`variant=offline` or `--offline`), `kerghan up` fails
  before touching the instance, saying it needs the online variant. `/vault/.env` still holds
  `PHPMYADMIN_IMAGE` there, as a plain tag that is never used.
- **Older image.** With an explicit `image-tag` older than `FIRST_PHPMYADMIN_VERSION`, `kerghan up`
  prints a hint and does not publish the port.
- **Same port.** A `phpmyadmin-port` equal to the effective Kerghan port (`-p` included) fails
  before touching the instance. A busy `phpmyadmin-port` reuses the port-in-use warning, naming
  `phpmyadmin-port`.
- **First start downloads the image.** The first start with a given image version pulls phpMyAdmin,
  and `kerghan up` says so (`kerghan logs` shows the progress). If Docker Hub is unreachable,
  Compose cannot pull it and starts none of the services, so Kerghan stays down until a successful
  `kerghan up`, or `kerghan up --no-phpmyadmin`. Once the image is cached, Kerghan keeps working if
  phpMyAdmin fails.

## `kerghan diagnose`

When the running instance has phpMyAdmin on, `diagnose` reports an `[info]` line with the published
address (`[warn]`, with "reachable from other machines", on a non-loopback address) and a
`phpmyadmin` service line (`[ok]` when running, `[warn]` otherwise). It never changes the verdict
or the exit code, and there is no HTTP probe or listener check on its port. Whether it is on or off,
a running state that differs from the config prints the usual `applies on the next 'kerghan up'`
note, which also reveals a forgotten `--phpmyadmin`. See [client-diagnose.md](client-diagnose.md).

## Using it safely

- **Log in as `kerghan`**, with the MySQL password: `KERGHAN_MYSQL_PASSWORD` in `kerghan.env`
  (read it with `kerghan configure --show-secrets KERGHAN_MYSQL_PASSWORD`). A new installation has a
  generated one; an installation created before that has none, so it uses the default `kerghan`
  until `kerghan reset` (which generates one). `root` is refused.
- **The default password is publicly known**, and `kerghan` can change or delete all of Kerghan's
  data. The default loopback bind is the real protection: only processes on the host can reach it.
  Blocking `root` limits damage and accidents; it does not make the default password safe.
  Only an installation that still uses it is affected.
- **`phpmyadmin-bind` is independent of `bind` and `auto-login`**, so opening Kerghan to the LAN
  never opens phpMyAdmin. A non-loopback `phpmyadmin-bind` is an explicit opt-in: `kerghan up`
  (and `kerghan configure`) warn that other machines can reach the database UI and that the MySQL
  password crosses the network unencrypted, and, with the default password (a new installation
  has its own), that it is publicly known, with a hint to this page. It only warns and never refuses to start.
- **Reaching it remotely** is safer with the default bind: an SSH tunnel
  (`ssh -L 3050:127.0.0.1:3050 <host>`, then browse `http://127.0.0.1:3050` on your machine), or an
  HTTPS reverse proxy in front of `127.0.0.1:<phpmyadmin-port>` (the setup for Kerghan itself is in
  [https.md](https.md); the recipe was not tried for phpMyAdmin).
- **Change the MySQL password on an existing installation that still has the default** before
  opening it to a network (or wipe its data with `kerghan reset`, which generates one). The
  stack uses one value for `kerghan` and `root`, so change both inside MySQL, then set the same
  value in `kerghan.env`. The password must not contain spaces, quotes or backslashes.

  ```bash
  read -rs -p 'New MySQL password: ' NEW_PASSWORD; echo
  printf "ALTER USER 'kerghan'@'%%' IDENTIFIED BY '%s'; ALTER USER 'root'@'%%' IDENTIFIED BY '%s'; ALTER USER 'root'@'localhost' IDENTIFIED BY '%s';\n" \
    "$NEW_PASSWORD" "$NEW_PASSWORD" "$NEW_PASSWORD" |
    kerghan compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot'
  printf '%s\n' "$NEW_PASSWORD" | kerghan configure KERGHAN_MYSQL_PASSWORD=-
  unset NEW_PASSWORD
  kerghan down && kerghan up
  ```

  `read -s` keeps the password off the screen and the shell history, and `printf` is a shell
  builtin, so it never appears in the process list. `KERGHAN_MYSQL_PASSWORD` is a masked secret
  key: `kerghan configure` prints `KERGHAN_MYSQL_PASSWORD: changed` and never the old or new value
  (read it back with `kerghan configure --show-secrets KERGHAN_MYSQL_PASSWORD`). Do the SQL step first: until `kerghan.env` holds
  the new value, a restart would fail to connect. `kerghan configure KERGHAN_MYSQL_PASSWORD=-` warns
  when the data volume exists, because MySQL keeps its password until the SQL step is done; the
  command above does it in the right order, so the warning is expected there. `--unset` of the key
  is refused.
- **Back up first.** Editing data directly bypasses the application's validation and events, so
  take a backup before changing anything.

## Testing

`standalone/test/phpmyadmin.bats` (settings, flags, arguments, warnings, recreation, failures,
wizard) and the phpMyAdmin tests of `diagnose.bats`, `completion*.bats` and `update.bats` cover the
client. The smoke test (`standalone/scripts/smoke_test.sh`, online image) checks that with it off no
container exists and its image was not pulled, then recreates the container with the profile on a
second port, on the same data volume: the login page answers, the container runs the pinned digest,
`kerghan` can log in and `root` is refused, `/health.json` keeps answering (also with phpMyAdmin
stopped), and after recreating without the profile the container and the port are gone and the data
is still there. With `SMOKE_EXPECT_OFFLINE=true` it only checks that the feature is absent. See
[release-and-caveats.md](release-and-caveats.md#testing).

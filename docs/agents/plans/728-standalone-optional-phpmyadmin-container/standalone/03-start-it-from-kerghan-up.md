# Start it from `kerghan up`

- Parse `--phpmyadmin` and `--no-phpmyadmin`. Precedence: flag, config, default. Nothing is written to the config.
- **Fail before touching the instance** (before secrets are generated or the running container is compared) when phpMyAdmin is on and:
  - the variant is offline (config or `--offline`): say it needs the online variant, and suggest `--no-phpmyadmin` or `variant=online`;
  - its port equals the effective Kerghan port, `-p` included.
- **Older image:** add `FIRST_PHPMYADMIN_VERSION`, set to the release that ships this feature (`0.14.0` if it is the next one). When `image-tag` is set to an older `x.y.z`, print a hint and treat phpMyAdmin as off. Check only an explicit `image-tag`, never the client's own `KERGHAN_VERSION`, which stays below the constant until the release bump.
- **Arguments:** when on, `up_instance` adds `-e COMPOSE_PROFILES=phpmyadmin` and `-p <phpmyadmin-bind>:<phpmyadmin-port>:8081`. When off, it adds neither.
- **Recreate:** read the running address from the container's published `8081/tcp` port, and compare it with the wanted one (nothing when off). A failed `docker inspect` must count as "unknown" and recreate, as `running_auto_login` does, so phpMyAdmin is never left on by mistake. Print a clear reason: turning on, turning off, or moving to another address.
- **Warning on a non-loopback bind** (exit code unchanged): other machines can reach the database UI, and the MySQL password crosses the network unencrypted. When `KERGHAN_MYSQL_PASSWORD` is missing, empty or `kerghan` in `kerghan.env`, also say that the password is publicly known, with a hint pointing to the docs. Never print the password.
- **Port conflict:** reuse `warn_port_conflict` for the second port. Its texts name Kerghan and `port`, so make the service and the setting parameters. When `vault up` fails on a busy port and phpMyAdmin is on, the hint also names `phpmyadmin-port`.
- **Failed start:** when `vault up` fails with phpMyAdmin on, hint at `kerghan up --no-phpmyadmin` (see the note on failed downloads in [standalone.md](../standalone.md)). In the background the download happens after `vault up` returns, so also print, when turning it on, that the first start downloads the image and that `kerghan logs` shows the progress.
- **URL:** print the phpMyAdmin URL next to Kerghan's, in both the started and the "already running" messages, through `advertised_url`.

`kerghan update` restarts through a plain `cmd_up`, so it uses the config and forgets the flag, like every other flag. No change is needed there. `down` and `reset` remove the container already: Compose shuts down with the same environment.

## Files to Change

- `standalone/bin/kerghan` — `cmd_up`, `up_instance`, `warn_port_conflict`, the new helpers and constant
- `standalone/test/phpmyadmin.bats` — new: arguments on and off, flag precedence, loopback bind with `bind=0.0.0.0`, both warnings, recreation reasons, unknown state, the two failures, older `image-tag`, port conflict, URL output
- `standalone/test/stubs/docker` — the published `8081/tcp` address (off by default), kept separate from the `*HostPort*` case
- `standalone/test/update.bats` — a restart ignores an earlier `--phpmyadmin`

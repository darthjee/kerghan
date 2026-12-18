# Issue: Standalone: optional phpMyAdmin container

## Description

Add an optional phpMyAdmin container to the standalone (Vault-based) distribution, so the owner of an instance can inspect and change data when needed. The main example is making a user an admin: there is no admin-provisioning endpoint or CLI, only a manual `UPDATE` on `auth_users`.

- Disabled by default.
- Enabled by a setting of the `kerghan` client.
- Published on its own, configurable host port.

## Problem
Some changes can only be made directly in the database, and the standalone distribution offers no convenient way to do that: MySQL is internal to the Vault container and never published, so the owner has to run SQL through nested containers.

## Expected Behavior
- By default nothing changes: no phpMyAdmin container, port or image download.
- With `phpmyadmin=true`, or with `kerghan up --phpmyadmin` for a single run, `kerghan up` starts phpMyAdmin and prints its URL (`http://127.0.0.1:3050` by default).
- Turning it off again removes the container and the port on the next `kerghan up`, keeping the data.

## Solution

### Container

- Add a `phpmyadmin` service to `standalone/vault/docker-compose.yml`, gated by the Compose profile `phpmyadmin`.
- When enabled, the client passes `COMPOSE_PROFILES=phpmyadmin` to the Vault container with `-e`, and adds a second `-p`. When disabled, the container is not created, no port is published and the image is not pulled.
- The service connects only to the `mysql` service (fixed `PMA_HOST`), waits for it to be healthy, uses the bounded logging anchor, and publishes a fixed port inside Vault (for example `8081:80`).
- It uses `restart: "no"`, so a container left over from an unclean shutdown is not revived by the inner Docker daemon after the feature is disabled.
- Nothing depends on it: Kerghan must keep working if phpMyAdmin fails to run.
- Add `COMPOSE_PROFILES` to `CLIENT_MANAGED_KEYS`, so `kerghan.env` cannot set it as well.

### Image

- Use the official `phpmyadmin` image, version 5.2.3 (multi-arch), pinned by digest in the root `images` file under the key `phpmyadmin`, and add that key to `MULTI_ARCH_KEYS`.
- Expose it as `PHPMYADMIN_IMAGE` in `/vault/.env`, like the other inner images.

### Settings

| Key | Values | Default |
|---|---|---|
| `phpmyadmin` | `true` \| `false` | `false` |
| `phpmyadmin-port` | 1-65535 | `3050` |
| `phpmyadmin-bind` | an IPv4 address | `127.0.0.1` |

- All three work in `~/.kerghan/config`, `kerghan configure`, `kerghan wizard` and bash completion. The wizard asks for `phpmyadmin` only with `--advanced` (like `file-logs`), and for the port and bind only when it is enabled.
- `kerghan up --phpmyadmin` and `kerghan up --no-phpmyadmin` override the `phpmyadmin` setting for that run, following `--[no-]auto-login` (flag, then config, then default), and are offered by bash completion. Nothing is written to the config, so the next plain `kerghan up` goes back to the configured value. The port and bind have no flags.
- Changing `phpmyadmin`, or `phpmyadmin-port` or `phpmyadmin-bind` while it is enabled, recreates the instance on the next `kerghan up`. The data volume is kept.
- `kerghan up` prints the phpMyAdmin URL when it is enabled.

### Security

- Published on `phpmyadmin-bind`, which defaults to `127.0.0.1`: no access from other machines. It is independent of `bind` and `auto-login`, so opening Kerghan to the LAN never opens phpMyAdmin.
- A non-loopback `phpmyadmin-bind` is an explicit opt-in. `kerghan up` then warns that other machines can reach the database UI and that the MySQL password crosses the network unencrypted.
- If the MySQL password is still the default (`KERGHAN_MYSQL_PASSWORD` is not set in `kerghan.env`, or is `kerghan`), the warning also says that the password is publicly known, and a hint points to the steps to change it. It only warns and never refuses to start, like auto-login on a non-loopback `bind`.
- Document how to change the MySQL password on an existing installation: one command that changes it inside MySQL for both `kerghan` and `root` (the stack uses a single value for both), then the same value in `kerghan.env`.
- Document the safer ways to reach it remotely with the default bind: an SSH tunnel, or an HTTPS reverse proxy in front of it.
- No automatic login: the service sets no `PMA_USER`, so the official image uses its login page (cookie authentication). The MySQL credentials are never passed to the container.
- Block the MySQL `root` account in phpMyAdmin, whatever the bind, with its `AllowRoot` option set to `false` in a small configuration file mounted into the container. Users log in as `kerghan`, which has full access to the `kerghan` database. This limits damage and accidents; it does not make the default password safe, since `kerghan` can still change or delete all of Kerghan's data. `root` stays available through the `mysql` command line inside the container.
- The default MySQL password is the well-known `kerghan`, so the default loopback bind is the real protection. Document this.
- Document that editing data directly bypasses the application's validation and events, and recommend a backup first.

### `kerghan diagnose`

When the running instance has phpMyAdmin enabled, report:

- **Instance:** a line with the published address, `[info]` on a loopback address and `[warn]` on any other.
- **Services:** the `phpmyadmin` state, `[ok]` when running and `[warn]` otherwise. It never changes the verdict or the exit code, because Kerghan works without it.

Whether it is enabled or not, when the running state (on or off, port or bind) differs from the config, print the usual note that the config applies on the next `kerghan up`. This also covers a forgotten `--phpmyadmin`.

There is no HTTP probe of phpMyAdmin and no listener check on its port.

### Online variant only

The offline image does not bundle phpMyAdmin. It is about 206 MB compressed, and the offline variant stores image data twice and loads every tarball on each start, so all offline users would pay for a feature that is off by default.

With phpMyAdmin enabled (by the setting or `--phpmyadmin`) and the offline variant (from `variant=offline` or `--offline`), `kerghan up` fails before touching the instance, with an error saying that phpMyAdmin needs the online variant.

## Alternatives considered

- **Start the container always and only hide the port:** rejected. It wastes memory and a download, and the profile is just as simple.
- **Adminer:** much smaller (about 44 MB compressed), but phpMyAdmin is what the development stack already uses, and size matters little when only the users who enable it download it.
- **Serve it through Tent under a path:** rejected. It would put a database UI on Kerghan's origin and on its possibly LAN-visible port.
- **A client command to make a user an admin:** useful, but it does not replace general data access. It is tracked in #729.

## Edge cases

- `phpmyadmin-port` equal to the effective Kerghan port, including one given with `up -p`: fail before touching the instance.
- `phpmyadmin-port` in use by another process: reuse the existing port conflict warning and hint, naming `phpmyadmin-port`.
- `image-tag` set to a release older than this feature: print a hint that phpMyAdmin needs a newer image, and do not publish the port.
- `kerghan reset` and `kerghan down` also remove the phpMyAdmin container.

## Backward compatibility

Off by default. Existing instances keep their behavior, and no existing config file needs a change. A `kerghan.env` that sets `COMPOSE_PROFILES` by hand is now refused, with a hint.

## Testing

- **Bats (client):** defaults, validation, `configure`, wizard, completion sync, the flags and their precedence over the config, the arguments passed to `vault up` when on and off, the default loopback bind even with `bind=0.0.0.0`, a custom `phpmyadmin-bind` and its warning (with the default and with a custom MySQL password), recreation on change, the `kerghan diagnose` lines (on, off, down, open to the network, different from the config) with an unchanged verdict, and the failures above.
- **Smoke test (online image; the offline run only checks that the feature is absent):** when off, no phpMyAdmin container exists and its image was not pulled; when on, the login page answers on its port, `kerghan` can log in, `root` is refused, and `/health.json` still works; after turning it off with the data volume kept, the container is gone.
- **Image pins:** extend the `/vault/.env` checks to the new variable, and keep `scripts/bump_image.sh --check` passing.

## Scope

**In scope:** the compose service, image pin, client settings, tests, `config.example`, and the docs: `docs/agents/standalone.md` (which lists phpMyAdmin as out of scope today), `docs/agents/standalone/`, the environment-variable contract, `docs/agents/architecture/security.md`, the first-admin instructions in `docs/agents/modules/auth/admin-and-events.md`, and the README.

**Out of scope:** production and Render, the development stack's phpMyAdmin, built-in HTTPS for phpMyAdmin, the offline variant, automatic login, `up` flags for the port and bind, `kerghan diagnose` probes of phpMyAdmin, a command to make a user an admin (#729), and a random MySQL password for new installations (#730).

## Benefits
Instance owners can inspect and fix data, such as promoting an admin, from a browser, at no cost to anyone who leaves it disabled.

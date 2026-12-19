# Standalone: images, caveats and testing

Part of [Standalone Distribution](../standalone.md). Image tags and versioning, caveats and how the distribution is tested.

## Images and versioning

| Image | Built from | Tags |
|---|---|---|
| `darthjee/kerghan` | `dockerfiles/release_kerghan/Dockerfile` | `<v>`, `latest` |
| `darthjee/kerghan-standalone` | `dockerfiles/kerghan_standalone/Dockerfile`, target `standalone` | `<v>`, `latest` |
| `darthjee/kerghan-standalone` | same file, target `standalone-offline` | `<v>-offline`, `latest-offline` |

- All of them are multi-arch manifests (amd64 and arm64 under one tag), published to Docker Hub on
  every semver git tag.
- `<v>` is the app's git semver tag (for example `0.5.0`), not the `version` file, which only
  tracks the `*-base` images.
- `darthjee/kerghan-standalone:<v>` (both variants) always runs `darthjee/kerghan:<v>`, pinned at
  release time to the digest pushed for that tag (see [Pins at release time](#pins-at-release-time)).
- The client pins an exact version; `latest` and `latest-offline` exist for convenience only.

Pinned images (every external image of the distribution; the key in parentheses is its line in the
root `images` file; `darthjee/kerghan` is pinned too, but by the release, see below):

| Image | Pin | Architectures |
|---|---|---|
| `darthjee/vault` (base) | `0.4.0` | multi-arch manifest |
| `mysql` (inner) | `mysql:8.4.11` (`mysql`) | multi-arch manifest |
| `mysql-legacy` (inner, migration only) | `mysql:9.3.0` (`mysql-legacy`) | multi-arch manifest |
| `darthjee/tent` (inner) | `darthjee/tent:1.5.0` (`tent`) | multi-arch manifest |
| `docker` (inner, log collector) | `docker:27.5.1-cli` (`docker-cli`) | multi-arch manifest |
| `phpmyadmin` (inner, optional, online variant only) | `phpmyadmin:5.2.3` (`phpmyadmin`) | multi-arch manifest |

Each one is pinned as `<repo>:<tag>@sha256:<digest of the multi-arch index>`; the tables and prose
show the tag only. Change a pin with `scripts/bump_image.sh <key> <tag>` (or
`scripts/bump_image.sh <key>` to accept an upstream rebuild of the same tag), never by editing the
Dockerfile or the inner compose file: see [Image pins](../architecture/infra/ci-setup.md#image-pins).
A Vault pin change must also update `VAULT_VERSION` in `standalone/install.sh`;
`scripts/bump_vault.sh <version>` does both. Change Tent only with `scripts/bump_tent.sh <version>`,
then follow [Tent pin](../architecture/infra/ci-setup.md#tent-pin), which includes the security
recheck. How the references reach the inner stack, and how a user can override them, is in
[`/vault/.env` and image pins](inner-stack.md#vaultenv-and-image-pins).

### Pins at release time

- The release inspects the **pinned index** (the full reference, not whatever the tag points at
  today), pulls each inner image by its `linux/<arch>` manifest digest, re-tags it as the plain
  `<repo>:<tag>` the offline `/vault/.env` references, and saves it.
- The inner `darthjee/kerghan` is pinned too, to the multi-arch index digest `release-kerghan`
  records when it pushes `darthjee/kerghan:<v>`. The online image references
  `darthjee/kerghan:<v>@sha256:<digest>` in `KERGHAN_IMAGE`, and the offline `kerghan.tar` is saved
  from that same pinned reference and holds it as the plain `darthjee/kerghan:<v>` (see
  [`/vault/.env` and image pins](inner-stack.md#vaultenv-and-image-pins)).
- Every image that ships in standalone must be a multi-arch index with `linux/amd64` and
  `linux/arm64`. `scripts/bump_image.sh` refuses another one at bump time, and the release checks
  the inner images again before saving them (the multi-platform build itself fails if the
  `vault` base lacks a platform).
- The outer image is pinned by digest in released clients. The release records the
  multi-arch index digests of `darthjee/kerghan-standalone:<v>` and `:<v>-offline` as it pushes
  them, smoke-tests the offline image by its digest, and stamps both into the `kerghan` asset's
  `KERGHAN_IMAGE_DIGEST` / `KERGHAN_IMAGE_DIGEST_OFFLINE` lines before `SHA256SUMS` is computed.
  `standalone/bin/kerghan` in the repository stays unstamped (both lines empty).
- On the client side, a stamped client runs `darthjee/kerghan-standalone:<v>[-offline]@sha256:<digest>`
  for its pinned tag, and falls back to the tag when unstamped or under an `image-tag` override.
  `up` recreates an instance whose digest differs at the same tag (`image digest changed`), but not
  one started by tag before the pin; `diagnose` says whether the image is pinned by digest. See
  [the client](client.md) for the reference and the comparison rules.

The CI jobs that build and publish the images and the client assets (`release-kerghan`,
`release-kerghan-standalone`, `release-kerghan-assets`) are documented in
[architecture/infra/releases.md](../architecture/infra/releases.md).

## Caveats

- **HTTPS.** On a loopback `bind` (the default `127.0.0.1`) the client drops `Secure` from the
  session cookies (`KERGHAN_COOKIE_SECURE=false`), so login works over plain HTTP at the
  [advertised URL](client.md#advertised-url) in every browser, Safari included. On a non-loopback
  `bind` (`0.0.0.0` or a LAN IP) the client passes `KERGHAN_COOKIE_SECURE=loopback`: the backend
  then drops `Secure` per request only when the `Host` is loopback (`localhost`, `127.0.0.0/8`,
  `[::1]`) over plain HTTP. So with `0.0.0.0`, browsing from the host keeps the login over
  `http://127.0.0.1:<port>` in every browser, and over `http://localhost:<port>` in browsers that
  send `Sec-Fetch-Site` (others get `403` on writes from `localhost`, see
  [Same origin and `OriginGuard`](inner-stack.md#same-origin-and-originguard)). This needs a
  Kerghan image from 0.11.0 or later; an older backend reads `loopback` as `Secure`. Hosts
  reaching it by a LAN address still get `Secure` cookies and plain-HTTP login fails silently:
  put your own TLS reverse proxy in front of it and set `FRONTEND_BASE_URL` to the `https` URL
  (`kerghan configure FRONTEND_BASE_URL=https://...`; the client then passes `true`), as described
  in [https.md](https.md). Plain-HTTP login from the LAN is not supported, by design; `kerghan up`
  hints at this on non-loopback binds. Accepted limitation: cookies are not
  port-scoped, so on a loopback host they are also sent to other services on the same host name.
  `localhost` and `127.0.0.1` are different
  cookie hosts: logging in on one does not log in the other. An `https` `FRONTEND_BASE_URL` is also
  required to enable the GitHub OAuth App and GitHub App integration types.
- **Log files.** With `file-logs=true` (the default) the `tent` and `kerghan` logs are written to
  `~/.kerghan/logs` (or `log-dir`), 10 MB per file, 5 rotated copies. They survive `kerghan down`
  and `kerghan reset`; delete them with `rm -r ~/.kerghan/logs`. On Docker Desktop for macOS a
  custom `log-dir` must be inside a shared file path. The outer Vault container's own log is
  unbounded (the client does not use Vault's `--log-opt` option, [darthjee/vault#81](https://github.com/darthjee/vault/issues/81), yet); set `log-opts` in Docker's `daemon.json` to cap it. Needs an
  image from the release that ships the collector; see [Log files](inner-stack.md#log-files).
- **Query strings in `tent.log`.** The access log records no query string or `Referer`, but lines
  logged by an older Tent stay in `tent.log*` until rotation: access lines from before Tent 1.4.0,
  and error lines from before 1.5.0, which still end with `referer: <value>`. See
  [Access log shape](inner-stack.md#access-log-shape).
- **Docker Engine before 28.0 on Linux exposes `127.0.0.1` ports to the LAN.** This is a known
  Docker issue ([moby#45610](https://github.com/moby/moby/issues/45610)), fixed in Docker Engine
  28.0: on older engines, hosts on the same LAN segment can reach a port published on
  `127.0.0.1` by routing to the container's address. The default `bind=127.0.0.1` is the guard for
  automatic login, so on Linux use Docker Engine 28.0 or later (check with
  `docker version --format '{{.Server.Version}}'`), or turn automatic login off.
- **Effective client IP only measured on Docker Desktop for macOS.** The
  [Effective client IP](inner-stack.md#effective-client-ip) findings are not verified yet for:
  - a Linux host with native Docker, with and without Sysbox;
  - a full end-to-end check with a `kerghan-standalone` image that contains the default-user
    backend (`status.json` reports `admin` from the host browser with the default settings); only
    the network path was measured;
  - Linux with `bind=0.0.0.0`: LAN clients are expected to reach the inner service through DNAT
    with their real, often private, address, which is inside the allowlist. This is why the
    non-loopback warning exists and why `bind` is the real guard;
  - the "not reachable from other interfaces" check of the default bind, repeated on Linux with
    Docker Engine 28 or later (see the Docker Engine caveat above).

  How to run each check: [Verifying the effective client IP](inner-stack.md#verifying-the-effective-client-ip).
- **Back up `~/.kerghan/kerghan.env`.** Losing it logs everyone out and makes the stored
  integration credentials unreadable (they are encrypted with `KERGHAN_INTEGRATIONS_KEY`). Without
  it, `kerghan up` refuses to start until the file is restored or the data is wiped with
  `kerghan reset`.
- **The MySQL password is fixed when the data volume is created.** A new installation gets a
  generated `KERGHAN_MYSQL_PASSWORD` in `kerghan.env`. Setting it later only applies to a fresh
  volume (after `kerghan reset`), unless you also change it inside MySQL (one command for `kerghan`
  and `root`, see [Using it safely](phpmyadmin.md#using-it-safely)); `kerghan configure` warns
  when you change it while the data exists, and `update` never adds it. An installation created
  before it was generated uses the default, `kerghan`, which is publicly known, until
  `kerghan reset` replaces it with a generated one; it matters once [phpMyAdmin](phpmyadmin.md) is
  opened to a network.
- **phpMyAdmin's first start downloads its image, and a failed download keeps Kerghan down.** When
  Compose cannot pull one enabled service's image it starts none of them, so turning phpMyAdmin on
  with Docker Hub unreachable leaves Kerghan down until a successful `kerghan up`, or
  `kerghan up --no-phpmyadmin`. It only affects the first start with a given image version. It needs
  the online variant (see [phpmyadmin.md](phpmyadmin.md)).
- **Disk growth.** Older inner images accumulate in `vault-kerghan-data` after upgrades, and the
  offline variant stores image data twice. There is no automatic pruning; to clean up while the
  instance is running, remove the inner images no container uses:

  ```bash
  docker exec vault-kerghan docker image prune -a -f
  ```

  Unused images of the host Docker (for example older `darthjee/kerghan-standalone` tags) are
  cleaned up as usual with `docker image prune -a` on the host.
- **A pinned digest can disappear upstream.** If Docker Hub garbage-collects an untagged manifest
  (after a tag is rebuilt), or a repository is deleted, an already released **online** image can no
  longer pull it on a host that does not hold it yet. The **offline** image carries the bytes and is
  the durable option.
- **No silent upstream patches.** A pinned image does not pick up a rebuild of its tag (for example
  a base OS security fix); it arrives with a Kerghan release after a deliberate bump (see
  [Drift and security patches](../architecture/infra/ci-setup.md#drift-and-security-patches)).
- **Some images are still pulled by tag.** A released client pulls
  `darthjee/kerghan-standalone:<v>[-offline]` by the digest stamped at release,
  but an unstamped client (run from the
  repository) and an `image-tag` override pull it by tag, and a locally built online image without
  `KERGHAN_DIGEST` pulls the stack `darthjee/kerghan:<v>` by tag (released images pin it).
- **Overriding an image variable** (`TENT_IMAGE`, `KERGHAN_IMAGE`, `LOGS_IMAGE`, `MYSQL_IMAGE`,
  `MYSQL_LEGACY_IMAGE`, `PHPMYADMIN_IMAGE` in `kerghan.env`) runs an unpinned image, at the user's own responsibility;
  see [Overriding an image](inner-stack.md#overriding-an-image).
- **No running downgrades.** Running an older image against a newer schema is unsupported;
  `kerghan up` refuses it. `kerghan update` can downgrade the client (after a confirmation), but
  never restarts the instance on a downgrade (see [Upgrading](install.md#upgrading)).
- **One instance per host.** The instance name `kerghan` is fixed.
- **Demo user.** The demo-seed migration also creates the `demo` user in standalone databases.
  `KERGHAN_DEMO_PASSWORD` is not passed to the stack, so its password falls back to a non-working
  placeholder. A future epic will handle the demo user in standalone.
- **Failed migration.** A migration that fails during an upgrade keeps the backend from starting;
  it shows up in `kerghan status` and `kerghan logs`. Recovery is to fix forward with the next
  release.
- **Backend down.** While the backend is stopped, restarting or failing (for example after a
  failed migration), the UI still loads but API calls answer an empty `502`. If the backend hangs,
  they answer `504` after 10s. Check `kerghan status` and `kerghan logs`.
- **macOS AirPlay Receiver.** While it is on, ControlCenter listens on `*:5000` and `*:7000`
  (IPv4 and IPv6). Docker's `127.0.0.1:<port>` bind still succeeds, but `localhost` resolves to
  `::1` first and reaches AirPlay, which answers `403` with `Server: AirTunes`. To tell which one
  answers, `curl -si http://127.0.0.1:<port>` shows `Server: Apache` when it is Kerghan's Tent.
  Fixes: pick another port (`kerghan up -p <port>`), or turn off System Settings > General >
  AirDrop & Handoff > AirPlay Receiver. The client advertises the published address
  (`http://127.0.0.1:<port>` with the default bind, see
  [Advertised URL](client.md#advertised-url)), so only a hand-typed `localhost` (or an old
  `localhost` bookmark) hits AirPlay. `kerghan up` still warns about this clash, and
  `kerghan diagnose` lists the processes listening on the port (see
  [client-diagnose.md](client-diagnose.md)).

## Testing

| What | How |
|---|---|
| Build the online image locally | `make build-standalone` (tags `darthjee/kerghan-standalone:dev`) |
| Smoke-test it | `make standalone-smoke`, which runs `standalone/scripts/smoke_test.sh`: boots the image with `--privileged`, checks `/health.json` and `/` through Tent, checks that `/health.json` identifies Kerghan (`"app":"kerghan"` and a `<n>.<n>.<n>` `version`, equal to the tag of `KERGHAN_IMAGE` in `/vault/.env` when that tag is a release version, so an inner image released before the marker fails), restarts with the data volume kept, and checks no env file or secret is baked in. It checks that `/vault/.env` holds only the six `*_IMAGE` variables: `KERGHAN_IMAGE` must be `darthjee/kerghan:<KERGHAN_VERSION>` (the script's input), with an optional digest online and none with `SMOKE_EXPECT_OFFLINE=true`, and each of the other five must equal its line of the `images` file in the checkout the test runs from (the full digest reference online, the plain tag offline), so test an image from a checkout that matches it; for the online image it also checks, after the boot, that the inner `mysql`, `tent` and `logs` containers (and `kerghan`, when `KERGHAN_IMAGE` carries a digest; an unpinned local build skips that check and says so) run images whose `RepoDigests` holds the pinned digest and that `mysql-legacy` was not pulled. With phpMyAdmin off it checks that no inner `phpmyadmin` container exists and its image was not pulled; in the online image it then recreates the container with `COMPOSE_PROFILES=phpmyadmin` and a second published port (`SMOKE_PHPMYADMIN_PORT`, default `3081`) on the same data volume, and checks the login page, the pinned digest, that `kerghan` can log in and `root` is refused, that `/health.json` still answers (also with phpMyAdmin stopped), and that recreating without the profile removes the container and closes the port while the data stays (see [phpmyadmin.md](phpmyadmin.md#testing)). It also mounts a host directory for the log files and checks `tent.log` and `kerghan.log` (timestamps, modes, owner), that a request path is logged, that a killed collector restarts and keeps appending, and that the files survive the restart. It checks that the access log holds the request path but no query string, `Referer` or Basic password (on `tent.log` and `docker compose logs tent`, plus no query string in `kerghan.log`). It also checks the error log: a `POST` to a path no rule matches, carrying a `Referer` and a query string, must produce Tent's `[DEBUG]` error line for its path, and neither value may appear in any line of `tent.log` or `docker compose logs tent`. In both variants, before the restart, it checks the backend command behind `kerghan make-admin` (see [client.md](client.md#make-admin)): it registers a user, checks the session is not an admin, promotes the user with `docker compose exec kerghan node dist/auth/cli/make-admin.js`, checks that the same session now reports an admin without a new login, that promoting again exits 0 with "already an admin", and that an unknown user exits 4 (so an inner `kerghan` image published before the command fails the smoke test). Needs `--privileged` support on the host Docker. |
| Verify the effective client IP | `standalone/scripts/verify_client_ip.sh [probe\|reach\|e2e]`, run by hand (no `make` target): measures the address the backend sees through Vault, and checks `status.json` against a running instance. See [Verifying the effective client IP](inner-stack.md#verifying-the-effective-client-ip). |
| Client and installer tests | The bats suite in `standalone/test/` (with `helpers/` and command `stubs/`): `docker-compose run --rm standalone_tests`. CI runs it in the `standalone_tests` job. It also covers `configure` and `wizard` (`configure_files.bats`, `configure.bats`, `wizard.bats`, `configure_security.bats`; see the "Required tests" sections of the [Client config](client-config.md) pages), `update` (`update.bats`; see the "Required tests" sections of [Client update](client-update.md)), and bash completion (`completion.bats`, `completion_command.bats`, `completion_safety.bats`, `completion_sync.bats`, `install_completion.bats`; see the "Required tests" sections of [Client completion](client-completion.md)). The whole suite also runs under bash 3.2 (the version macOS ships): `docker-compose run --rm standalone_tests_bash32`, in CI job `standalone_tests_bash32`. |

The release job smoke-tests the published offline image on amd64 with `SKIP_BUILD=true` and
`SMOKE_EXPECT_OFFLINE=true`, which also checks that the stack started from the preloaded tarballs
(see [architecture/infra/releases.md](../architecture/infra/releases.md)). The arm64 image is checked by hand.

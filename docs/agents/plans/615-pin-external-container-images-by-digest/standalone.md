# Standalone Plan: Pin external container images by digest

Main plan: [plan.md](plan.md)

## Shared contracts

- **Relies on** the root `images` pins file and `scripts/bump_image.sh` from infra (format and keys as in [plan.md](plan.md#shared-contracts)). Read the `tent`, `docker-cli`, `mysql` and `mysql-legacy` keys. `tent=` no longer exists in `version`.
- **Produces** `/vault/.env` with exactly `TENT_IMAGE`, `KERGHAN_VERSION`, `LOGS_IMAGE`, `MYSQL_IMAGE` and `MYSQL_LEGACY_IMAGE`: full pinned references in the `standalone` target, and references with `@sha256:<digest>` stripped in `standalone-offline`.
- **Relies on** the offline tarballs being re-tagged as plain `repo:tag` by infra's release script.
- **Writes literal copies that `bump_image.sh --check` verifies:** the `vault` value in `FROM ... AS standalone`, the `whoami` value in `standalone/scripts/verify_client_ip/docker-compose.yml`, the `alpine` value in `smoke_test.sh`, and tag-only prose in `docs/agents/standalone/`.

## Steps

- [01 — Standalone Dockerfile writes `/vault/.env` from `images`](standalone/01-dockerfile-env.md)
- [02 — Inner compose uses MySQL image variables; pin helper compose](standalone/02-inner-compose.md)
- [03 — Smoke test asserts pinned references](standalone/03-smoke-test.md)
- [04 — Standalone docs and specs](standalone/04-docs.md)

## CI Checks

- `standalone/`: `docker-compose run --rm standalone_tests` or `bats standalone/test` (CI job: `standalone_tests`).
- Bash 3.2: `KERGHAN_TEST_BASH32=1 bats standalone/test` in the `bats_bash32` image (CI job: the bash 3.2 standalone job).
- Pins: `scripts/bump_image.sh --check` (CI job: `scripts_tests`).
- Image and smoke test: `standalone/scripts/smoke_test.sh` (online), and with `SMOKE_EXPECT_OFFLINE=true` against an offline build (CI: the standalone release and smoke jobs).

## Notes

- **The user escape hatch stays.** `kerghan.env` reaches the Vault container with `--env-file`, so a user can override any `*_IMAGE`. Do not add these keys to `CLIENT_MANAGED_KEYS`; document it instead (step 04).
- **No user action on upgrade.** The new variables ship inside the image's `/vault/.env`, so `kerghan update-env` needs no change. Data volumes are unaffected, because the MySQL versions are unchanged.
- **Out of scope:** the client still pulls `darthjee/kerghan-standalone:<version>` by tag (#626).
- `FROM darthjee/vite_kerghan-base:<v>` (frontend stage) is a repository-built image, so it is not digest-pinned. It may need the base version bump that infra makes (see [infra.md](infra.md#notes)); keep it in sync in the same PR.

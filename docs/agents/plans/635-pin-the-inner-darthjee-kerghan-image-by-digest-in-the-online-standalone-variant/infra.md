# Infra Plan: Pin the inner darthjee/kerghan image by digest in the online standalone variant

Main plan: [plan.md](plan.md)

## Shared contracts

- **Produce** `release/kerghan-digest`: one line, `kerghan=sha256:<64 hex>`, from the buildx metadata of the `darthjee/kerghan` push.
- **Hand it over** from `release-kerghan` to `release-kerghan-standalone` through the CircleCI workspace.
- **Pass** `--build-arg KERGHAN_DIGEST=<digest>` to both standalone builds (`standalone` and `standalone-offline`). The standalone Dockerfile consumes it: it is optional there, but the release must always set it.
- **Save** the offline `kerghan.tar` from `darthjee/kerghan:<tag>@<digest>`, still tagged as the plain `darthjee/kerghan:<tag>`.

## Steps

- [01 — Record the darthjee/kerghan digest](infra/01-record-kerghan-digest.md)
- [02 — Hand the digest over in CircleCI](infra/02-circleci-workspace.md)
- [03 — Pin the inner image in the standalone release](infra/03-standalone-release-pin.md)
- [04 — Release docs](infra/04-release-docs.md)

## CI Checks

- `bin/`, `scripts/test/`: `bats scripts/test` through docker-compose, the same as CI (CI job: `scripts_tests`)

## Notes

- `build-and-release` (Render) also requires `release-kerghan`, and attaching or persisting the new file doesn't affect it. Pinning the Render `FROM` is out of scope (#638).
- Running `bin/release_kerghan.sh release` must stay exactly as it is today (same arguments, same exit codes).

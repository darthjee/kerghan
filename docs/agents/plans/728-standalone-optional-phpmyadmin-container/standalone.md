# Standalone Plan: Standalone: optional phpMyAdmin container

Main plan: [plan.md](plan.md)

## Shared contracts

- Consume the `phpmyadmin` key of `images` (produced by infra, Step 1 of its plan).
- Produce `PHPMYADMIN_IMAGE` in `/vault/.env`: the full digest reference online, the plain tag offline.
- Fixed port inside Vault: `8081`. Compose profile: `phpmyadmin`.

## Steps

- [01 — Add the inner service](standalone/01-add-the-inner-service.md)
- [02 — Add the client settings](standalone/02-add-the-client-settings.md)
- [03 — Start it from `kerghan up`](standalone/03-start-it-from-kerghan-up.md)
- [04 — Report it in `kerghan diagnose`](standalone/04-report-it-in-kerghan-diagnose.md)
- [05 — Extend the smoke test](standalone/05-extend-the-smoke-test.md)
- [06 — Update the docs](standalone/06-update-the-docs.md)

## CI Checks

- `standalone/`: `docker-compose run --rm standalone_tests` (CI job: `standalone_tests`)
- `standalone/`: the same suite on bash 3.2 (CI job: `standalone_tests_bash32`)
- `standalone/vault/`, `dockerfiles/kerghan_standalone/`: `scripts/bump_image.sh --check`
- Manual: `make build-standalone` and `make standalone-smoke`. The online smoke test is not a CI job; the release only smoke-tests the offline image

## Notes

- The client must stay compatible with bash 3.2, and any change to a command, flag or `configure` key updates the completion in the same PR.
- **A failed image download stops the whole stack.** Checked while planning: when Compose cannot pull one enabled service's image, it starts none of them. So enabling phpMyAdmin with Docker Hub unreachable leaves Kerghan down until the next successful `kerghan up`, or `kerghan up --no-phpmyadmin`. This only affects the first start with a given image version, since it is cached afterwards. It is accepted: print the hint from step 03 and document it. "Kerghan keeps working if phpMyAdmin fails" holds once the image is there.
- Checked while planning: `docker compose config` in the Vault image leaves the service out without the profile, and Vault's entrypoint runs a plain `docker compose`, so it inherits `COMPOSE_PROFILES`.

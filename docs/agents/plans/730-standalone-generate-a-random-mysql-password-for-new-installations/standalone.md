# Standalone Plan: Standalone: generate a random MySQL password for new installations

Main plan: [plan.md](plan.md)

## Overview
All the behavior lives in `standalone/bin/kerghan`. The inner compose file does not change.

## Context
MySQL fixes its password when the data volume is created, so `kerghan.env` must only gain or change `KERGHAN_MYSQL_PASSWORD` when no volume exists. `ensure_env_file` is the only function that creates the file, and its callers (`up`, `configure`, the wizard) already refuse to run when the file is missing but the volume exists.

## Steps

- [01 — Generate the password in a new kerghan.env](standalone/01-generate-in-new-env-file.md)
- [02 — Replace a default password on reset](standalone/02-replace-default-on-reset.md)
- [03 — Guard the key in configure](standalone/03-guard-configure.md)
- [04 — Run the smoke test with a generated password](standalone/04-smoke-test.md)
- [05 — Update the docs](standalone/05-docs.md)

## CI Checks
- `standalone`: `bats standalone/test`, run in the `bats/bats:1.11.0` image through `docker-compose` (the `scripts_tests` service uses that image), never on the host (CI job: `standalone_tests`). CI also runs the suite on bash 3.2, so use no bash 4 features.

## Notes
- The password must never reach stdout, stderr or a command line of the client.
- `.gitguardian.yaml` is a root file. Reuse the fixture passwords it already lists (`s3cret-value`, `N3wPassw0rdXyz`, `0ldPassw0rdXyz`, `KERGHAN_MYSQL_PASSWORD=kerghan`) so it needs no change; if a new one is unavoidable, add it there as part of this plan.
- Keep the `${KERGHAN_MYSQL_PASSWORD:-kerghan}` fallbacks in `standalone/vault/docker-compose.yml`: existing installations depend on them.
- "Blank" means empty (`KERGHAN_MYSQL_PASSWORD=`), as in `mysql_password_is_default`: compose uses a value made of spaces literally.

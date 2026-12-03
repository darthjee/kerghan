# Proxy Plan: Tent rules: share one canonical copy of each rule file across the three configuration trees

Main plan: [plan.md](plan.md)

## Shared contracts

- Canonical files: `proxy/prod_configuration/rules/{backend,probes,frontend,redirects}.php`.
- Dev: infra mounts `./proxy/prod_configuration/rules` at `/var/www/html/shared_rules` (read-only) on `kerghan_proxy`. You make `proxy/dev_configuration/configure.php` load `rules/frontend.php`, then `../shared_rules/probes.php`, `../shared_rules/backend.php`, `../shared_rules/redirects.php` (last).
- Standalone: the standalone agent deletes `standalone/vault/tent/configuration/rules/` and adds `COPY proxy/prod_configuration/rules/ /vault/tent/configuration/rules/` to `dockerfiles/kerghan_standalone/Dockerfile`.
- Tests read under `$KERGHAN_REPO_ROOT` (default `/kerghan`); infra mounts `proxy/prod_configuration`, `proxy/dev_configuration`, `standalone/vault/tent/configuration`, `dockerfiles/kerghan_standalone/Dockerfile` and `docker-compose.yml` there.

## Steps

- [01 — Point the dev tree at the shared rules](proxy/01-dev-tree-shared-rules.md)
- [02 — Load rules from the single source in the tests](proxy/02-single-source-rule-loader.md)
- [03 — Structural test against copies coming back](proxy/03-structural-test.md)
- [04 — Update the docs](proxy/04-docs.md)

## CI Checks

- `proxy/`: `docker-compose run proxy_tests` (CI job: `proxy_extension_tests`)
- `proxy/`: the `proxy_lint` docker-compose service (PSR-12 via root `phpcs.xml`)

## Notes

- Never run `php` on the host; always through `docker-compose`.
- Dev behaviour change to verify manually: `docker-compose up kerghan_proxy` still serves the SPA, `/health.json` and the `/path -> /#/path` redirect.

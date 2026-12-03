# Plan: Tent rules: share one canonical copy of each rule file across the three configuration trees

Issue: [630-tent-rules-share-one-canonical-copy-of-each-rule-file-across-the-three-configuration-trees.md](../../issues/630-tent-rules-share-one-canonical-copy-of-each-rule-file-across-the-three-configuration-trees.md)

## Overview

`proxy/prod_configuration/rules/` becomes the single source of `backend.php`, `probes.php`, `frontend.php` and `redirects.php`. Prod and its deploy job are untouched. The standalone image copies the prod rules in at build time, and its repo tree loses its `rules/` folder. Dev keeps only its own `rules/frontend.php` and loads the other three through a read-only `/var/www/html/shared_rules` mount; the only change in dev's behaviour is that the catch-all redirect honours `X-Skip-Cache`. The proxy tests drop the per-tree dimension and gain a structural test that fails if a copy comes back.

## Agents involved

- [proxy](proxy.md)
- [standalone](standalone.md)
- [infra](infra.md)

## Shared contracts

- **Canonical rule files:** `proxy/prod_configuration/rules/{backend,probes,frontend,redirects}.php`. Content unchanged (only the "three copies" docblocks in `backend.php`/`probes.php` are reworded by proxy).
- **Dev runtime path:** `docker-compose.yml` service `kerghan_proxy` mounts `./proxy/prod_configuration/rules:/var/www/html/shared_rules:ro` (infra). `proxy/dev_configuration/configure.php` loads, in order: `__DIR__ . '/rules/frontend.php'`, `__DIR__ . '/../shared_rules/probes.php'`, `__DIR__ . '/../shared_rules/backend.php'`, `__DIR__ . '/../shared_rules/redirects.php'` (proxy). After the change, `proxy/dev_configuration/rules/` holds only `frontend.php`.
- **Standalone image:** `dockerfiles/kerghan_standalone/Dockerfile`, stage `standalone`, right after `COPY standalone/vault/ /vault/`: `COPY proxy/prod_configuration/rules/ /vault/tent/configuration/rules/` (standalone). `standalone/vault/tent/configuration/rules/` no longer exists in the repo; `standalone/vault/tent/configuration/configure.php` keeps requiring `__DIR__ . '/rules/<file>'`.
- **Test mounts** (`proxy_tests` in `docker-compose.yml`, all `:ro` under `/kerghan`, i.e. `$KERGHAN_REPO_ROOT`; infra): `./proxy/prod_configuration`, `./proxy/dev_configuration`, `./standalone/vault/tent/configuration`, `./dockerfiles/kerghan_standalone/Dockerfile` → `/kerghan/dockerfiles/kerghan_standalone/Dockerfile`, `./docker-compose.yml` → `/kerghan/docker-compose.yml`. CircleCI's `proxy_extension_tests` already sets `KERGHAN_REPO_ROOT=/tmp/checkout` (full checkout), so no path change is needed there.
- **Order of work:** standalone and infra can run in parallel with proxy; the structural test (proxy step 03) asserts the state the other two produce, so the suite only goes green once all three are done.

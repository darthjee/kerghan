# Infra Plan: Tent rules: share one canonical copy of each rule file across the three configuration trees

Main plan: [plan.md](plan.md)

## Shared contracts

- On `kerghan_proxy`, add the volume `./proxy/prod_configuration/rules:/var/www/html/shared_rules:ro` — exactly this text; proxy's `SharedRulesLayoutTest` matches it. Dev's `configure.php` requires `__DIR__ . '/../shared_rules/<file>'`. The mount sits beside `configuration/`, not inside it, so Docker never creates a root-owned mountpoint inside the bind-mounted `proxy/dev_configuration/`.
- `proxy_tests` mounts, all read-only under `/kerghan` (the tests' `$KERGHAN_REPO_ROOT` default): `./proxy/prod_configuration`, `./proxy/dev_configuration`, `./standalone/vault/tent/configuration`, `./dockerfiles/kerghan_standalone/Dockerfile:/kerghan/dockerfiles/kerghan_standalone/Dockerfile:ro`, `./docker-compose.yml:/kerghan/docker-compose.yml:ro`.

## Implementation Steps

### Step 1 — docker-compose mounts

Add the `shared_rules` mount to `kerghan_proxy`, next to the existing `./proxy/dev_configuration:/var/www/html/configuration/` line, with a comment (dev loads probes/backend/redirects from the prod tree, issue #630). In `proxy_tests`, keep the three tree mounts, add the Dockerfile and `docker-compose.yml` file mounts, and reword the comment above them: the tests load the canonical rules from `proxy/prod_configuration/rules/` and `SharedRulesLayoutTest` reads the dev tree, the standalone tree, the standalone Dockerfile and this compose file.

### Step 2 — CircleCI comment and CI docs

`.circleci/config.yml` `proxy_extension_tests` (around line 286): the comment says the tests load the real rules of the three trees; reword to the canonical prod rules plus the layout check. No functional change: `KERGHAN_REPO_ROOT=/tmp/checkout` is a full checkout. `copy_proxy_configuration` is unchanged. `docs/agents/architecture/infra/ci-jobs.md` line 14: same rewording for `proxy_extension_tests`.

## Files to Change
- `docker-compose.yml` — `kerghan_proxy` and `proxy_tests` volumes.
- `.circleci/config.yml` — comment in `proxy_extension_tests`.
- `docs/agents/architecture/infra/ci-jobs.md` — `proxy_extension_tests` row.

## CI Checks
- `docker-compose run proxy_tests` (CI job: `proxy_extension_tests`)

## Notes
- Do not change `copy_proxy_configuration` or `bin/deploy_frontend.sh`: prod deploys the same tree as today.

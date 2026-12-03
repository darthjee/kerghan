# Issue: Tent rules: share one canonical copy of each rule file across the three configuration trees

## Description

Follow-up of #619's alternatives discussion. Kerghan's Tent rule files exist in three copies, one per configuration tree: `proxy/dev_configuration/rules/`, `proxy/prod_configuration/rules/` and `standalone/vault/tent/configuration/rules/`. This issue keeps **one canonical copy** of every rule file shared between trees, so a change is made once instead of three times.

How each tree reaches its runtime today:

- **Prod** is not an image: CircleCI's `copy_proxy_configuration` job rsyncs `proxy/prod_configuration/` to the host over SSH (`bin/deploy_frontend.sh upload`), then copies the server-only `locals.php` and `.htaccess` into the release before the atomic swap.
- **Standalone** is baked by `COPY standalone/vault/ /vault/` in `dockerfiles/kerghan_standalone/Dockerfile` (build context: repo root; `standalone-offline` extends that stage) and mounted read-only into Tent by the inner compose stack (`./tent/configuration:/var/www/html/configuration:ro`).
- **Dev** is a bind mount: `./proxy/dev_configuration:/var/www/html/configuration/` on `kerghan_proxy`.

Symlinks fail on both shipped paths: `rsync -a` uploads them as dangling links, and Docker `COPY` keeps links inside a copied folder as links.

## Problem

- `backend.php` and `probes.php` are byte-identical in all three trees.
- `frontend.php` and `redirects.php` are byte-identical between prod and standalone (standalone's `configure.php` already says it "mirrors `proxy/prod_configuration/` and must be kept in sync").
- Dev's `redirects.php` differs from prod's only by accident: it hard-codes `http://backend:8080` (the value dev's `locals.php` already sets as `$backendHost`) and lacks `'skip_cache_header' => 'X-Skip-Cache'`.
- Dev's `frontend.php` differs on purpose (Vite dev server proxying and a looser dev CSP behind `FRONTEND_DEV_MODE`).

Every shared change has to be made in two or three places. `ProbeFallbackTest` and `BackendRuleTest` police byte-identity for `probes.php` and `backend.php`, but only after the fact, and nothing polices `frontend.php`/`redirects.php`.

## Expected Behavior

- `proxy/prod_configuration/rules/` is the single source of `backend.php`, `probes.php`, `frontend.php` and `redirects.php`.
- The standalone tree has no `rules/` folder in the repo; the image gets the prod rules at build time.
- The dev tree keeps only its own `rules/frontend.php`; it loads `probes.php`, `backend.php` and `redirects.php` from the prod tree.
- Production deploys exactly the same files, through the same unchanged job.
- The standalone image contains the same rule files at the same paths as today.
- In dev, the only change in behaviour is that the catch-all redirect handler honours `X-Skip-Cache`, like prod and standalone.
- Tests fail if a copy of a shared rule file comes back in the dev or standalone tree.

## Solution

**Canonical copy: `proxy/prod_configuration/rules/`.** Prod keeps its files where they are, so the production deploy (rsync + atomic swap) is untouched. A neutral folder (e.g. `proxy/shared_rules/`) was rejected because it would need an extra copy step in the prod deploy job, and dropping that step would break production.

### Standalone (`standalone` agent)

- Delete `standalone/vault/tent/configuration/rules/`.
- In `dockerfiles/kerghan_standalone/Dockerfile`, after `COPY standalone/vault/ /vault/`, add `COPY proxy/prod_configuration/rules/ /vault/tent/configuration/rules/`. `Dockerfile.dockerignore` does not exclude `proxy/prod_configuration/`; keep it that way.
- `standalone/vault/tent/configuration/configure.php` keeps requiring `__DIR__ . '/rules/<file>'` in the same order; update its header comment to say the rules are copied from `proxy/prod_configuration/rules/` at image build time.

### Dev (`infra` agent for compose, `proxy` agent for the configuration)

- Delete `proxy/dev_configuration/rules/backend.php`, `probes.php` and `redirects.php`.
- In `docker-compose.yml`, mount `./proxy/prod_configuration/rules:/var/www/html/shared_rules:ro` on `kerghan_proxy`. The mount sits beside `configuration/`, not inside it, so Docker never creates a root-owned mountpoint inside the bind-mounted `proxy/dev_configuration/` on the host.
- `proxy/dev_configuration/configure.php` loads, in the current order: `rules/frontend.php`, `../shared_rules/probes.php`, `../shared_rules/backend.php`, `../shared_rules/redirects.php` (last).
- Dev's `locals.php` already defines `$backendHost` and `$cacheFolder`, which is everything the three shared files read.

### Prod

No change to files or to the deploy job.

### Tests (`proxy` agent; `infra` for the CI/compose wiring)

- `RuleLoader` reads the shared rules from `proxy/prod_configuration/rules/` only; `ProbeFallbackTest` and `BackendRuleTest` drop the per-tree dimension (`treeProvider`/`withTrees`) and the byte-identity assertions. Their behavioural assertions stay.
- New structural test in the proxy suite, failing when copies come back:
  - `standalone/vault/tent/configuration/rules/` does not exist;
  - `proxy/dev_configuration/rules/` contains only `frontend.php`;
  - dev's `configure.php` requires `../shared_rules/probes.php`, `../shared_rules/backend.php` and `../shared_rules/redirects.php`;
  - `dockerfiles/kerghan_standalone/Dockerfile` copies `proxy/prod_configuration/rules/` into `/vault/tent/configuration/rules/`.
- `proxy_tests` in `docker-compose.yml` mounts what the tests now read (the prod tree, dev's `configure.php`/`rules/`, the standalone `configuration/` folder and the standalone Dockerfile); update the CircleCI comment next to `KERGHAN_REPO_ROOT` accordingly.
- Manual check: `docker-compose up kerghan_proxy` serves `/health.json`, the SPA and the `/path -> /#/path` redirect; a standalone image build boots Tent with the four rules.

### Docs (`architect`)

Update the passages describing the three copies and their byte-identity: `docs/agents/architecture/proxy.md` (the `backend.php`/`probes.php` sections and the tree overview), `docs/agents/standalone/inner-stack.md`, `docs/agents/folder-structure.md`, `docs/agents/architecture/infra/ci-jobs.md` and `.claude/agents/proxy.md`, plus any other reference to `standalone/vault/tent/configuration/rules/`.

### Out of scope

- Unifying dev's `frontend.php` with prod's (intentional differences).
- `configure.php` and `locals.php`: they stay per tree.
- Any change to the prod deploy job.

### Edge cases

- Rule order is unchanged in every tree: frontend, probes, backend, redirects last.
- The shared files keep the `RuleLoader` contract (only `Configuration::buildRule()`, only documented globals).
- Already released standalone images are self-contained and unaffected.
- No runtime cost (same `require_once` of the same files). The dev `shared_rules` mount is read-only and dev-only; prod and standalone paths do not change.

## Benefits

- Each rule change is made once; prod and standalone can no longer drift.
- Removes three duplicate rule files from standalone and three from dev.
- Byte-identity tests are replaced by a structural guard that prevents copies from coming back.

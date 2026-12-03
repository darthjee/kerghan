# Standalone Plan: Tent rules: share one canonical copy of each rule file across the three configuration trees

Main plan: [plan.md](plan.md)

## Shared contracts

- Canonical files: `proxy/prod_configuration/rules/{backend,probes,frontend,redirects}.php` (owned by proxy).
- You add, in stage `standalone` of `dockerfiles/kerghan_standalone/Dockerfile`, right after `COPY standalone/vault/ /vault/`: `COPY proxy/prod_configuration/rules/ /vault/tent/configuration/rules/` — exactly this line; proxy's `SharedRulesLayoutTest` matches it as text.
- `standalone/vault/tent/configuration/rules/` must not exist in the repo afterwards; `configure.php` stays in place (the test checks it).

## Implementation Steps

### Step 1 — Copy the prod rules into the image

Delete `standalone/vault/tent/configuration/rules/` (all four files). Add the `COPY` line above with a short comment ("Tent rules: single source in proxy/prod_configuration/rules/, issue #630"). `standalone-offline` extends `standalone`, so it inherits the files. `Dockerfile.dockerignore` does not exclude `proxy/prod_configuration/`; leave it so. Keep `configure.php`'s requires as they are (`__DIR__ . '/rules/<file>'`, same order), and rewrite its header comment: the rules are copied from `proxy/prod_configuration/rules/` at image build time; only `locals.php` is specific to standalone.

### Step 2 — Update the standalone docs

`docs/agents/standalone/inner-stack.md` (around lines 165-172): the Tent configuration no longer "mirrors" prod and needs no manual sync; its rules are copied from `proxy/prod_configuration/rules/` at build time. `.claude/agents/standalone.md` line 14: note that `tent/configuration/rules/` is filled at build time from the prod tree, not kept in `standalone/vault/`.

## Files to Change
- `standalone/vault/tent/configuration/rules/backend.php` — delete.
- `standalone/vault/tent/configuration/rules/probes.php` — delete.
- `standalone/vault/tent/configuration/rules/frontend.php` — delete.
- `standalone/vault/tent/configuration/rules/redirects.php` — delete.
- `dockerfiles/kerghan_standalone/Dockerfile` — add the `COPY` of the prod rules.
- `standalone/vault/tent/configuration/configure.php` — header comment.
- `docs/agents/standalone/inner-stack.md` — mounts/sync passage.
- `.claude/agents/standalone.md` — scope line.

## CI Checks
- `standalone/`: `docker-compose run standalone_tests` (CI job: `standalone_tests`)
- `proxy/` structural test: `docker-compose run proxy_tests` (CI job: `proxy_extension_tests`)

## Notes
- Manual check: build the standalone image (and, if practical, `standalone/scripts/smoke_test.sh`) and confirm Tent boots with the four rules under `/vault/tent/configuration/rules/`.

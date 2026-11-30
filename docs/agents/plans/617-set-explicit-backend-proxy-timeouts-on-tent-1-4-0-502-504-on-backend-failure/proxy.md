# Proxy Plan: Set explicit backend proxy timeouts on Tent 1.4.0 (502/504 on backend failure)

Main plan: [plan.md](plan.md)

## Shared contracts

Produce, in `proxy/dev_configuration/rules/backend.php` and
`proxy/prod_configuration/rules/backend.php`, the handler keys `'connect_timeout' => 2` and
`'timeout' => 10` (PHP ints), plus the shared docblock note from [plan.md](plan.md#shared-contracts).
The standalone agent mirrors the prod file byte for byte.

## Steps

- [01 — Add timeouts to the backend rules](proxy/01-add-timeouts-to-backend-rules.md)
- [02 — Update the inline rule mirrors in the proxy tests](proxy/02-update-inline-rule-mirrors.md)
- [03 — Add backend-failure tests (502/504)](proxy/03-add-backend-failure-tests.md)

## CI Checks

- `proxy/extension`: `docker-compose run --rm proxy_tests` (CI job: `proxy_extension_tests`)
- `proxy/`: `docker-compose run --rm proxy_lint` (phpcs, `phpcs.xml`; enforced via Codacy)
- Syntax: `docker run --rm -v "$PWD":/repo darthjee/tent:1.4.0 sh -c 'find /repo/proxy -name "*.php" -print0 | xargs -0 -n1 php -l'`

## Notes

- Never run `php` on the host; always use docker-compose / the Tent images.
- The config folders are not mounted into `proxy_tests`, so the tests cannot load the real rule
  files. Keep the "keep in sync" convention rather than adding a mount (that would need infra).
- Do not use reflection to read the private timeout fields. It is brittle across Tent upgrades.

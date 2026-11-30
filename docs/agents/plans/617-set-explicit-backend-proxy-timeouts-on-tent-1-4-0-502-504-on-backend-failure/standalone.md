# Standalone Plan: Set explicit backend proxy timeouts on Tent 1.4.0 (502/504 on backend failure)

Main plan: [plan.md](plan.md)

## Shared contracts

Rely on the proxy agent's `proxy/prod_configuration/rules/backend.php`, which gains
`'connect_timeout' => 2, 'timeout' => 10` and a docblock note. The standalone copy must stay
byte-identical to it.

## Implementation Steps

### Step 1 — Mirror the timeouts into the standalone backend rule

Once the proxy agent has updated `proxy/prod_configuration/rules/backend.php`, apply the same
handler keys and docblock note to the standalone rule. Then confirm that
`diff proxy/prod_configuration/rules/backend.php standalone/vault/tent/configuration/rules/backend.php`
prints nothing.

## Files to Change
- `standalone/vault/tent/configuration/rules/backend.php` — add `connect_timeout: 2` / `timeout: 10` and the docblock note

## CI Checks
- `standalone/`: `docker-compose run --rm standalone_tests` and `docker-compose run --rm standalone_tests_bash32` (CI jobs: `standalone_tests`, `standalone_tests_bash32`). They do not load the Tent config, but should stay green.
- PHP syntax: `docker run --rm -v "$PWD":/repo darthjee/tent:1.4.0 php -l /repo/standalone/vault/tent/configuration/rules/backend.php`

## Notes
- No new env vars, and no change to `standalone/vault/docker-compose.yml`, the Dockerfile or the client.

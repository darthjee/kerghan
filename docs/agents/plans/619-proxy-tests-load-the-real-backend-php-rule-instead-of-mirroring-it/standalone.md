# Standalone Plan: Proxy tests: load the real backend.php rule instead of mirroring it

Main plan: [plan.md](plan.md)

## Shared contracts

Apply the three edits from [plan.md → Canonical `rules/backend.php`](plan.md#canonical-rulesbackendphp) to `standalone/vault/tent/configuration/rules/backend.php`:

1. Remove the four unused `use` lines, keeping only `use Tent\Configuration;`.
2. `'timeout' => 10` becomes `'timeout' => $backendTimeout ?? 10`.
3. Insert the two docblock paragraphs, verbatim, before ` * Full strategy: ...`.

The result must be byte-identical to the proxy agent's `proxy/prod_configuration/rules/backend.php`. The proxy agent's `BackendRuleTest` enforces this.

## Implementation Steps

### Step 1: Make the standalone `backend.php` canonical

Apply the three edits above. Do not touch `locals.php`, because `$backendTimeout` must never be set there. Do not change `configure.php` either. Runtime behaviour is unchanged: the timeout stays 10s, and the removed imports were never used.

## Files to Change

- `standalone/vault/tent/configuration/rules/backend.php`: canonical content per the shared contract.

## CI Checks

- `proxy/`: `docker-compose run --rm proxy_tests` (CI job: `proxy_extension_tests`). The proxy tests load this file, and `BackendRuleTest` checks it is byte-identical to the others.

## Notes

- After the change, `diff standalone/vault/tent/configuration/rules/backend.php proxy/prod_configuration/rules/backend.php` must print nothing.

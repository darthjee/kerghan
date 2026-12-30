# Proxy Plan: Update tent and tent-test to 2.0.0

Main plan: [plan.md](plan.md)

## Shared contracts
- Create `proxy/prod_configuration/.configured` with `{"method":"committed"}`.
- The standalone agent creates `standalone/vault/tent/configuration/.configured`.
- `SharedRulesLayoutTest` asserts both markers and each tree's `configure.php` exist.

## Implementation Steps

### Step 1 — Prod marker and layout test
Add the marker and the assertions.

### Step 2 — Tests and lint
Run `proxy_tests` and `proxy_lint` with the 2.0.0 images (after the infra bump).

## Files to Change
- `proxy/prod_configuration/.configured`
- `proxy/extension/tests/proxy/SharedRulesLayoutTest.php`

## CI Checks
- `proxy/`: `docker compose run --rm proxy_tests` (CI job: `proxy_extension_tests`)
- `proxy/`: `docker compose run --rm proxy_lint`

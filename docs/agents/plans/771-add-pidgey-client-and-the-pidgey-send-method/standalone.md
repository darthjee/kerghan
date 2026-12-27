# Standalone Plan: Add pidgey-client and the pidgey send method

Main plan: [plan.md](plan.md)

## Shared contracts

`proxy` creates `proxy/prod_configuration/rules/recovery_email.php`, which the standalone image already copies with the other rules.

## Implementation Steps

### Step 1 — Load the new rule
Add `require_once __DIR__ . '/rules/recovery_email.php';` right before the `backend.php` line, since `backend.php` matches every `*.json`. No email settings change in standalone.

## Files to Change
- `standalone/vault/tent/configuration/configure.php` — load the rule.

## Notes
- Without this line, standalone keeps the 10 s timeout on that route.

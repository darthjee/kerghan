# Proxy Plan: Add pidgey-client and the pidgey send method

Main plan: [plan.md](plan.md)

## Shared contracts

The backend may hold `POST /admin/users/<digits>/send-recovery-email.json` for up to 45 s. The new rule times out at 55 s. `standalone` adds the require line to its own `configure.php`; your layout test asserts it.

## Implementation Steps

### Step 1 — Add the rule
Create `rules/recovery_email.php`: a `default_proxy` rule to `$backendHost` with `connect_timeout` 2, `timeout` 55, `skip_cache_header` `X-Skip-Cache`, the same two `prependMiddlewares` as `backend.php`, and one matcher `['method' => 'POST', 'type' => 'regex', 'pattern' => '#^/admin/users/\d+/send-recovery-email\.json$#']` (Tent matches the pattern against the request path). Require it right before `backend.php` in the prod and dev `configure.php`. Only call `Configuration::buildRule()` in the file, like the other shared rules. `$backendTimeout` does not apply to it.

### Step 2 — Tests and documentation
Test the shipped timeouts, what the matcher accepts and rejects (other methods, other admin routes, a non-numeric id), and that `backend.php` still ships 10 s. Add the file to `SharedRulesLayoutTest`'s canonical list and its load order, including the standalone `configure.php`. Update the proxy doc: rule order, the timeout exception and why.

## Files to Change
- `proxy/prod_configuration/rules/recovery_email.php` — new rule.
- `proxy/prod_configuration/configure.php`, `proxy/dev_configuration/configure.php` — load it before `backend.php`.
- `proxy/extension/tests/proxy/` — a test for the new rule, and `SharedRulesLayoutTest.php`.
- `docs/agents/architecture/proxy.md` — document the rule.

## CI Checks
- `proxy/`: `docker-compose run proxy_tests` (CI job: `proxy_extension_tests`)
- `proxy/`: `docker-compose run --rm proxy_lint` (local only)

## Notes
- Verify through a live `kerghan_proxy` that the route is served by the new rule.
- `SharedRulesLayoutTest` passes only once the `standalone` line is in.

# Extract the shared config builders

Create `backend/src/auth/tests/support/default-user-config.ts` and move into it the helpers from lines 1–35 of the current spec, exported:

- **`Values`:** the `Record<string, string | undefined>` type.
- **`VALID`:** the enabled, valid settings. Use `DEFAULT_USER_PASSWORD` imported from `./default-user-service-harness.js` as the password.
- **`fakeConfigService(values)`, `build(values)`, `errorOf(values)` and `allowlist(allowedIps)`:** unchanged behavior.

Also re-export the secret under a clear name, or have the specs import `DEFAULT_USER_PASSWORD` directly, so that the `values` and validation specs can still assert against it. Do not define a second copy of the literal.

Imports use the `.js` suffix, like the rest of the backend (`../../default-user.config.js`). The helper is test code only, at roughly 40 lines.

## Files to Change
- `backend/src/auth/tests/support/default-user-config.ts` — new file holding the shared `DefaultUserConfig` spec builders.

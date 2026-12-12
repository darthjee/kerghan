# Split the spec into concern specs

Move each test unchanged (same names, same assertions) into a new spec. Every spec uses the step-01 hook, and each one keeps the top-level `describe('GitHub App installation tokens', ...)` name so reports stay the same.

| New spec | Tests moved | Count |
|---|---|---|
| `github-installation-token-cache.mint.spec.ts` | mints with metadata-only permissions then lists; concurrent calls with one mint; reuses until `expires_at − 5 min`; never lets a cached token leave the module | 4 |
| `github-installation-token-cache.unauthorized.spec.ts` | 401 with a cached token (evict, mint once, retry once); retry also 401; fresh-token 401 (no retry, warn log) | 3 |
| `github-installation-token-cache.eviction.spec.ts` | `describe('eviction on delete and replace')` with its `IntegrationLifecycleService` `beforeEach` (3 tests); no caching a mint in flight across a Replace; no caching a mint in flight across an eviction | 5 |
| `github-installation-token-cache.mint-failures.spec.ts` | `describe('mint failures')`: 404/403 `it.each`, app-JWT 401, 5xx/rate-limit `it.each`, timeout | 4 blocks / 6 cases |
| `github-installation-token-cache.permission-sets.spec.ts` | `describe('per permission set')` with its local `acquire` helper (keep it local, since only this spec uses it) | 2 |

Totals: 17 blocks and 20 cases, the same as the original. Then delete `github-installation-token-cache.spec.ts`.

Imports stay specific to each file. For example, only the mint spec needs `inspect` and `GithubInstallationTokenCache`, only the eviction spec needs `IntegrationLifecycleService`/`EventEmitter2`/`LoggerService`, and only the permission-sets spec needs the permission constants and `Secret`. This keeps ESLint's unused-import rule satisfied.

## Files to Change
- `backend/src/integrations/tests/github-installation-token-cache.mint.spec.ts`: new.
- `backend/src/integrations/tests/github-installation-token-cache.unauthorized.spec.ts`: new.
- `backend/src/integrations/tests/github-installation-token-cache.eviction.spec.ts`: new.
- `backend/src/integrations/tests/github-installation-token-cache.mint-failures.spec.ts`: new.
- `backend/src/integrations/tests/github-installation-token-cache.permission-sets.spec.ts`: new.
- `backend/src/integrations/tests/github-installation-token-cache.spec.ts`: deleted.

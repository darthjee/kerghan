# Split the spec by concern
Replace `integrations-github.service.spec.ts` with four files. Each file:

- has a top-level `describe('IntegrationsGithubService', …)` (a concern suffix in the name is fine)
- calls `installNoNetworkGuard()`
- builds the harness in `beforeEach(() => { harness = buildGithubServiceHarness(); })`
- imports only what it uses from `support/integrations-github-fixtures.ts`, `support/integrations-github-harness.ts`, `support/github-builders.ts` and `support/no-network-guard.ts`

Move the tests verbatim: keep their names, `it.each` tables and assertions.

| File | Groups | Tests | Est. lines |
|---|---|---|---|
| `integrations-github.service.listing.spec.ts` | integration identity, `listUsableIntegrations`, `listIntegrations`, requests | 2 + 3 rows; 2; 1; 3 = 11 | ~150 |
| `integrations-github.service.status.spec.ts` | non-usable integrations are never called, status compare-and-set | 3 + 3 rows; 2 + 2 rows + 2 rows + 5 rows = 17 | ~140 |
| `integrations-github.service.canary.spec.ts` | credential canary sweep (keeps the `node:util` `inspect` and `githubAppTestKey` imports) | 1 | ~80 |
| `integrations-github.service.issues.spec.ts` | issue reads (`getIssue` and `probeIssues`) | 7 + 2 rows + 2 rows = 11 | ~170 |

Total: 11 + 17 + 1 + 11 = 40.


Delete the original `integrations-github.service.spec.ts`. Run ESLint on the four new files: no file may break `max-lines`, and there must be no unused imports.

## Files to Change
- `backend/src/integrations/tests/integrations-github.service.spec.ts`: deleted
- `backend/src/integrations/tests/integrations-github.service.listing.spec.ts`: new
- `backend/src/integrations/tests/integrations-github.service.status.spec.ts`: new
- `backend/src/integrations/tests/integrations-github.service.canary.spec.ts`: new
- `backend/src/integrations/tests/integrations-github.service.issues.spec.ts`: new

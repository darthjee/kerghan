# Add the shared service-spec helper

Create `backend/src/integrations/tests/support/integrations-service-spec.ts` (well under 300 lines) holding what the three specs share, moved verbatim from the current spec:

- `export const USER = 7;`
- `export function envelope(overrides: Record<string, unknown> = {}): never` — the PAT envelope with label `Work` and `CANARY_CLASSIC`.
- `export async function httpError(promise)` — keeps the `expect(error).toBeInstanceOf(HttpException)` check and the `{ status, body }` shape.
- `export function expectNoCanary(value: unknown)` — the `inspect`/`JSON.stringify` check against `CANARY_FRAGMENT`.
- `export function useIntegrationsServiceHarness(): () => IntegrationsHarness` — registers `beforeEach` (fresh `buildIntegrationsHarness()`) and the exact current `afterEach` canary checks (logger warn/error/info calls and the stored rows' `metadata`, `secretHint`, `githubLogin`, `label`), returning a getter for the current harness. Follow the shape of `useGithubAppFlow` in `support/github-app-flow-helpers.ts` (hook returning a getter) so the style stays consistent.

Import `IntegrationsHarness`, `buildIntegrationsHarness`, `CANARY_CLASSIC`, `CANARY_FRAGMENT` from `./integrations-harness.js`.

## Files to Change
- `backend/src/integrations/tests/support/integrations-service-spec.ts` — new shared helper and hook.

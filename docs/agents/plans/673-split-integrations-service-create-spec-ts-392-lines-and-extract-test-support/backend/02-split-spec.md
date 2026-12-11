# Split the spec into three files

Replace the single spec with three specs, each calling `useIntegrationsServiceHarness()` at the top of its outer `describe` (so the canary `afterEach` runs in every file) and importing the shared helpers from step 01. Move tests verbatim, only switching `harness` to the hook's getter (or a local `let harness` assigned in a `beforeEach` from the getter, whichever keeps bodies untouched).

- `integrations.service.create.spec.ts` (kept, rewritten) — `describe('IntegrationsService (create)')`: the `create` tests from today's lines 57–194 (allowlisted response, stored expiry, unsupported flow, bad credential, 423 while locked, the cap: 21st create, concurrent creates with the in-lock recheck, cap from config; label taken, cross-user isolation, same identity twice) **plus** "answers 409 when a parallel create wins the label race" (today's 303–315).
- `integrations.service.create-failures.spec.ts` (new) — `describe('IntegrationsService (create failures)')`: today's 195–302 (the `it.each` of GitHub rejections, rate-limit retry delay, cool-off trip/reset, concurrent failed creates, non-domain error pass-through, max-attempts burst, transient reservation give-back, expired cool-off re-lock).
- `integrations.service.replace-credential.spec.ts` (new) — `describe('IntegrationsService (replace credential)')`: today's `replaceCredential` block (318–392) with its `beforeEach` creating the integration and its 4 tests.

Keep the imports each file actually needs (`GithubClientError`, `LOCK_OWNER_ROW_SQL`, `QueryFailedError`, `githubUserResponse`, `CANARY_FINE`, ...); lint must not report unused ones. Check every resulting file is ≤ 300 lines and the test count matches the baseline.

## Files to Change
- `backend/src/integrations/tests/integrations.service.create.spec.ts` — reduced to the create happy path/validation/cap/label tests.
- `backend/src/integrations/tests/integrations.service.create-failures.spec.ts` — new, create failures and abuse guard.
- `backend/src/integrations/tests/integrations.service.replace-credential.spec.ts` — new, `replaceCredential`.

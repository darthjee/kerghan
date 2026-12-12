# Extract the mail service harness
Create `backend/src/mail/tests/support/mail-service-harness.ts` (300 lines or less). Move these into it:

- The fixtures, exported unchanged and still frozen: `enabledConfig`, `disabledConfig`, `validParams`, `templates`, `templateParams`, `entryPoints`, plus the `EntryPoint` type.
- A `useMailServiceHarness()` function that you call inside a `describe`. It registers the `beforeEach` that recreates `deliver`/`methods`/`logger` and the `afterEach` that calls `jest.restoreAllMocks()`. It returns an object whose accessors (`deliver`, `methods`, `logger`) read the current mocks, plus `makeService(config, methodsArg?, templatesArg?)`, which defaults to the current `methods` and the shared `templates`.

## Files to Change
- `backend/src/mail/tests/support/mail-service-harness.ts`: new file, with the fixtures and harness moved out of `mail.service.spec.ts`.

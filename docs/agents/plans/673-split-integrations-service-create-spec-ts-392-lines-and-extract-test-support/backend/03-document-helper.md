# Document the helper

Add a short paragraph to `docs/agents/modules/integrations.md`, next to the existing test-support paragraphs (the `github-app-flow-helpers.ts` / `oauth-app-flow-harness.ts` ones), stating that the `IntegrationsService` specs (`create`, `create-failures`, `replace-credential`) share `support/integrations-service-spec.ts`: `USER`, `envelope`, `httpError`, `expectNoCanary`, and `useIntegrationsServiceHarness()`, which builds a fresh harness per test and asserts no canary leaks into logs or stored rows after each test.

## Files to Change
- `docs/agents/modules/integrations.md` — document the new helper.

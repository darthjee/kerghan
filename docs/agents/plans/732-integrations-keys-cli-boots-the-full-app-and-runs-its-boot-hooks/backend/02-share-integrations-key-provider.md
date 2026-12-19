# Share the integrations key provider

Export the `INTEGRATIONS_KEY` provider definition (`provide`, `inject: [ConfigService]`, `useFactory: buildIntegrationsKeys`) once, as a typed `FactoryProvider<IntegrationsKey>` constant named `integrationsKeyProvider`, and use it in `IntegrationsModule`. The CLI module uses the same constant in the next step, so the server and the CLI cannot validate keys differently.

## Files to Change
- `backend/src/integrations/integrations-key.ts` — export `integrationsKeyProvider`
- `backend/src/integrations/integrations.module.ts` — use it instead of the inline provider; drop imports that are no longer used

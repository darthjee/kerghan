# Boot the CLI from a minimal module

1. Create `IntegrationsKeysModule`. It imports `CliBaseModule` and `TypeOrmModule.forFeature([Integration])`, and provides `integrationsKeyProvider`, `IntegrationsEncryptionService`, `IntegrationStoreService` and `IntegrationsKeyRotationService`. It never imports `IntegrationsModule`, `AuthModule`, `IssuesModule` or `WorkersModule`.
2. In the CLI, call `NestFactory.createApplicationContext(IntegrationsKeysModule, { logger: false, abortOnError: false })`. With `abortOnError: false` a boot failure is rethrown to the CLI's own `catch` (message on stderr, exit code `1`) instead of Nest exiting the process. Keep the console redirect to stderr, the usage check before booting (exit code `2`) and `app.close()` in `finally`. Update the doc comment, which says it boots `AppModule`.
3. Add `cliErrorMessage(error: unknown): string` and use it in the CLI's `catch`. It returns the error's message. When that is empty (possible with an `AggregateError` from a refused connection), it returns the error's `code`, or else its `name`. A non-`Error` value goes through `String()`. It never serializes the error object, which may carry query parameters. Leave `make-admin`'s `failureReport` as it is.
4. Remove `IntegrationsKeyRotationService` from the providers, exports, imports and doc comment of `IntegrationsModule`. Do it in the same commit as the CLI switch, since the old CLI resolves the service from there.

Specs:
- `integrations-keys.module.spec.ts`, modelled on `auth/tests/make-admin.module.spec.ts` with a fake data source:
  - provides `IntegrationsKeyRotationService`, with `getRepository` called with `Integration`;
  - has no `WorkersService`, `IssuesSyncBootstrap` or `DefaultUserService`;
  - fails to compile with a blank and with a malformed `KERGHAN_INTEGRATIONS_KEY`, with an error that names the variable and not the value.
  - Set `process.env.KERGHAN_INTEGRATIONS_KEY` explicitly for each case (a valid key in the passing ones) and restore the environment afterwards.
- `cli-error-message.spec.ts`: normal message, empty message with a `code`, empty message without one, and a non-`Error` value.

## Files to Change
- `backend/src/integrations/cli/integrations-keys.module.ts` — new minimal module
- `backend/src/integrations/cli/integrations-keys.ts` — boot the minimal module with the new options; use `cliErrorMessage`
- `backend/src/core/cli/cli-error-message.ts` — new helper, outside the folders excluded from coverage
- `backend/src/integrations/integrations.module.ts` — drop `IntegrationsKeyRotationService`
- `backend/src/integrations/tests/integrations-keys.module.spec.ts` — new
- `backend/src/core/tests/cli-error-message.spec.ts` — new

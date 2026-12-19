# Issue: integrations-keys CLI boots the full app and runs its boot hooks

## Description

The `integrations-keys` CLI (`backend/src/integrations/cli/integrations-keys.ts`) boots the full `AppModule` as an application context, so it also runs the application's boot hooks. Run it without them.

Found while enhancing #729, by reading the code; it has not been reproduced yet. #729 is now merged, and its `make-admin` command already boots a minimal module (`backend/src/auth/cli/make-admin.module.ts`). This issue applies the same pattern here.

## Problem

`NestFactory.createApplicationContext(AppModule)` runs every `onModuleInit` and `onApplicationBootstrap` hook. Both `status` (documented as read-only) and `reencrypt` therefore also:

- start the in-process worker engine (`WorkersService`);
- enqueue a reconcile for every pending issue-sync marker (`IssuesSyncBootstrap`), which can call and write to GitHub;
- synchronize the default user (`DefaultUserService`), when it is enabled, which can write to `auth_users` and revoke sessions.

Queues are in memory and per process, so when the command runs next to a live server, both processes may sync the same issues.

## Expected Behavior

- `integrations-keys status` and `reencrypt` start no workers, enqueue no issue sync and never touch the default user.
- `status` is really read-only.
- The stdout report, the exit codes (`0`, `1`, and `2` for a usage error) and the validation of `KERGHAN_INTEGRATIONS_KEY` / `KERGHAN_PREVIOUS_INTEGRATIONS_KEYS` stay the same.

## Solution

Boot a minimal `IntegrationsKeysModule` (`backend/src/integrations/cli/integrations-keys.module.ts`) instead of `AppModule`:

1. **Shared CLI base module.** Extract what `MakeAdminModule` already wires (global `ConfigModule`, `LoggingModule`, and the TypeORM connection from `buildTypeOrmOptions` with `retryAttempts: 0`) into one `CliBaseModule` (e.g. `backend/src/core/cli/cli-base.module.ts`). Both CLI modules import it. `make-admin` does not change otherwise.
2. **`IntegrationsKeysModule`** imports `CliBaseModule` and `TypeOrmModule.forFeature([Integration])`, and provides only `IntegrationsKeyRotationService`, `IntegrationStoreService`, `IntegrationsEncryptionService` and the `INTEGRATIONS_KEY` provider. It never imports `IntegrationsModule`, `AuthModule`, `IssuesModule` or `WorkersModule`.
3. **One `INTEGRATIONS_KEY` provider.** Export the provider definition once and use it in both `IntegrationsModule` and `IntegrationsKeysModule`, so the CLI and the server cannot validate keys differently.
4. **Clean up `IntegrationsModule`.** Remove `IntegrationsKeyRotationService` from its providers and exports, and from its doc comment: the CLI was its only consumer.
5. **Boot options.** Use `{ logger: false, abortOnError: false }`, like `make-admin`, so a boot failure reaches the CLI's own handler: message only on stderr, exit code `1`. When the error has an empty message (possible with an `AggregateError` from a refused connection), print its code or name instead of a blank line.

### Alternatives considered

- **Keep `AppModule` and disable its hooks with a flag:** rejected. Every hook, present and future, would have to honour the flag, and forgetting one brings the problem back silently.
- **Import `IntegrationsModule` in the minimal module:** rejected. It pulls in controllers, GitHub clients and the OAuth App / GitHub App configuration, none of which the command needs.
- **Duplicate the base wiring instead of sharing it:** rejected. With a second command, the copies could drift apart.

## Scope

**In scope:** the `integrations-keys` CLI, the shared base module, the move of `MakeAdminModule` onto it, and the related docs.

**Out of scope:** changes to the boot hooks, the rotation logic, the server's own boot, the behaviour of `make-admin`, the `yarn` and `make` command names, and a `kerghan` client command for key rotation in the standalone distribution.

## Edge Cases

- **Database unavailable:** the command fails on the first error instead of retrying with a delay of 3 seconds between attempts. Right after a cold start in dev, MySQL may not be ready yet: run the command again.
- **Missing or invalid integrations key:** still fails before any query, naming the variable and never its value, with exit code `1`.
- **Usage error:** still exits `2` without booting anything.
- **Running next to a live server:** safe. `reencrypt` keeps its conditional writes, so a concurrent credential replacement wins.

## Backward Compatibility

- No migration, API or environment variable change.
- **Intentional change:** other invalid settings (OAuth App, GitHub App, default user, mail, and so on) no longer stop this command, because it does not read them. The server still validates them at boot. `KERGHAN_SECRET_KEY` is still read, only to check that the integrations keys differ from it.
- Boot errors on stderr become a single message instead of Nest's formatted log with a stack trace.

## Security & Performance

- Removes unintended GitHub writes, `auth_users` writes and session revocations from an operator command.
- No key, ciphertext or secret is printed. Only error messages are printed, never error objects, since a driver error may carry query parameters.
- With Nest's logger off, nothing but the report can reach stdout (Nest writes warnings there today).
- Starts faster, with fewer modules.

## Testing

- **Module spec** (`backend/src/integrations/tests/integrations-keys.module.spec.ts`), modelled on `make-admin.module.spec.ts` with a fake data source:
  - it provides `IntegrationsKeyRotationService`, wired to the `Integration` repository;
  - it has no `WorkersService`, `IssuesSyncBootstrap` or `DefaultUserService`;
  - it fails to compile when `KERGHAN_INTEGRATIONS_KEY` is missing or invalid.
- **Existing specs** keep passing unchanged: `make-admin.module.spec.ts` covers the shared base module, and `integrations-key-rotation.service.spec.ts` covers the output text and exit-code logic.
- **Error message fallback:** keep it in a small function outside `cli/` (which is excluded from coverage) and unit test it.
- **Manual check** in dev, because the entrypoint has no automated test: run `make integrations-keys-status` and `make integrations-keys-reencrypt` with a pending issue-sync marker and the default user enabled. Confirm the report and exit code, that the marker is untouched and that `auth_users` is unchanged.

## Documentation

- `docs/agents/modules/integrations/security.md` (operator commands): the commands boot a minimal module and run no boot hooks.
- `docs/agents/environment-variables/key-rotation.md`: the commands validate only the integrations keys and fail at once when the database is unreachable.
- The doc comments of the CLI and of `IntegrationsModule`, and the comment in `backend/jest.config.ts` if it no longer matches.

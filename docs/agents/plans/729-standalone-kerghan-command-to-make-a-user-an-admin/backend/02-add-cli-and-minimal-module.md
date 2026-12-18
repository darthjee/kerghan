# Add the CLI and its minimal module

**Module:** `MakeAdminModule` imports only `ConfigModule.forRoot({ isGlobal: true })`, `LoggingModule`, the TypeORM connection and `TypeOrmModule.forFeature([User])`. It provides `AdminPromotionService` and `DefaultUserConfig` (same factory as `auth.module.ts`). It must not import `AuthModule`, `WorkersModule` or `IssuesModule`.

The connection options must not be a second copy: extract the `TypeOrmModule.forRootAsync` factory of `app.module.ts` into a shared function and use it in both, with no behavior change. It keeps `autoLoadEntities: true`, so only `User` is loaded here. Disable TypeORM's connection retries for the CLI (`retryAttempts: 0`, `abortOnError: false`), so a database that is down fails at once with a clean message.

**CLI:** follow `integrations/cli/integrations-keys.ts` (console redirected to stderr, `createApplicationContext`, `app.close()` in `finally`, `process.exitCode`). Keep it thin: move the mapping from result to output line, stream and exit code to a pure, unit-tested function, including the username escaping. Unexpected errors print `err.message` only, never the driver error object, its parameters or the connection settings.

Tests:

- the formatter: every result, plus usernames with newlines, escape sequences and bidirectional characters;
- a module spec proving that `MakeAdminModule` has no `WorkersService`, `IssuesSyncBootstrap` or `DefaultUserService`;
- the argument check: none, empty, two, and one starting with `-`.

## Files to Change

- `backend/src/auth/cli/make-admin.ts` — new entrypoint
- `backend/src/auth/cli/make-admin.module.ts` — new minimal module
- `backend/src/auth/make-admin-report.ts` — new result formatter, exit codes and argument check
- `backend/src/database/typeorm-options.ts` — new shared connection factory
- `backend/src/app.module.ts` — use the shared factory
- `backend/src/auth/tests/make-admin-report.spec.ts`, `backend/src/auth/tests/make-admin.module.spec.ts` — new tests
- `backend/package.json` — `auth:make-admin` script
- `backend/jest.config.ts` — exclude `auth/cli/**` from coverage, like `integrations/cli/**`

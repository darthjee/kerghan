# Extract the shared CLI base module

Create `CliBaseModule` with the wiring `MakeAdminModule` has today: `ConfigModule.forRoot({ isGlobal: true })`, `LoggingModule`, and `TypeOrmModule.forRootAsync` using `buildTypeOrmOptions(configService)` plus `retryAttempts: 0`. All three register globally, so nothing needs re-exporting.

`MakeAdminModule` then imports `CliBaseModule` and `TypeOrmModule.forFeature([User])`, and keeps its own providers. Its behaviour does not change, and `make-admin.module.spec.ts` must pass unmodified.

Document in the new module that it must never import a feature module, because their boot hooks would run next to the live server.

## Files to Change
- `backend/src/core/cli/cli-base.module.ts` — new: config, logging and fail-fast database connection
- `backend/src/auth/cli/make-admin.module.ts` — import `CliBaseModule` instead of wiring these itself; update the doc comment

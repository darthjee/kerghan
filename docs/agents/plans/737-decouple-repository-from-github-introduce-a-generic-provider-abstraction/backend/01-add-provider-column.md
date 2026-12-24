# Add Repository.provider column

Add a `provider` column to the `repositories` table and its entity, mirroring the existing `Integration.provider` column (`varchar(32)`, validated in code against an enum, not a DB-level enum type). Backfill every existing row to `'github'` in the same migration — every row today is GitHub-backed, so this is total and lossless. This is schema-only: no behavior changes yet, since nothing reads or writes the new column until later steps.

Define the provider enum/type analogous to `integration-enums.ts`'s `INTEGRATION_PROVIDERS`/`IntegrationProvider`, with `'github'` as the only value for now (the Provider abstraction in step 03 is what actually consumes it generically).

## Files to Change

- `backend/src/repositories/entities/repository-record.entity.ts` — add `@Column({ type: 'varchar', length: 32 }) provider!: string;`, following the same plain-string-column pattern `Integration.provider` already uses.
- `backend/src/database/migrations/<timestamp>-repositories-add-provider.ts` (new) — add the `provider` column, backfill every existing row to `'github'`, matching the naming/timestamp convention of the existing `repositories-create-*` migrations in this folder.
- A repository-provider enum/type module (placement is a judgment call — e.g. alongside `repository-record.entity.ts`, or a new `backend/src/repositories/types/repository-provider.ts`) defining the valid `provider` values, `['github']` today.
- `backend/src/database/tests/` — a migration test asserting every pre-existing row backfills to `provider: 'github'`, in the same style as the existing `integrations-migrations.spec.ts`.

import type { MigrationInterface } from 'typeorm';
import { getTestDataSource } from './db-tier/db-tier.js';
import { RepositoriesCreateRepositories20261113120022 } from '../migrations/20261113120022-repositories-create-repositories.js';
import { RepositoriesCreateRepositoriesSources20261113120023 } from '../migrations/20261113120023-repositories-create-repositories-sources.js';
import { RepositoriesCreateRepositoriesSourcePages20261113120024 } from '../migrations/20261113120024-repositories-create-repositories-source-pages.js';
import { RepositoriesCreateRepositoriesSyncStates20261113120025 } from '../migrations/20261113120025-repositories-create-repositories-sync-states.js';
import { RepositoriesCreateRepositoriesSourceStatuses20261113120026 } from '../migrations/20261113120026-repositories-create-repositories-source-statuses.js';
import { RepositoriesAddProvider20261124120031 } from '../migrations/20261124120031-repositories-add-provider.js';

const MIGRATIONS: Array<[string, MigrationInterface]> = [
  ['repositories', new RepositoriesCreateRepositories20261113120022()],
  ['repositories_sources', new RepositoriesCreateRepositoriesSources20261113120023()],
  ['repositories_source_pages', new RepositoriesCreateRepositoriesSourcePages20261113120024()],
  ['repositories_sync_states', new RepositoriesCreateRepositoriesSyncStates20261113120025()],
  ['repositories_source_statuses', new RepositoriesCreateRepositoriesSourceStatuses20261113120026()],
];

// `repositories` is recreated bare by `RepositoriesCreateRepositories20261113120022.up` (no
// `provider` column). The down/up roundtrip below must re-apply this later ALTER itself: the
// db-tier's `migrations` table already marks it executed, so `globalSetup` never runs it again
// for the worker schema this test lands on — any later `.db-spec.ts` sharing that worker (same
// long-lived connection, see `db-tier/migrate-test-database.ts`) would otherwise fail every
// `repositories` query with "Unknown column 'provider'" for the rest of the run.
const PROVIDER_MIGRATION = new RepositoriesAddProvider20261124120031();

async function indexesOf(table: string): Promise<Array<{ name: string; unique: boolean; columns: string }>> {
  const ds = await getTestDataSource();
  const rows: Array<{ name: string; non_unique: number | string; columns: string }> = await ds.query(
    'SELECT index_name AS name, MIN(non_unique) AS non_unique, '
    + 'GROUP_CONCAT(column_name ORDER BY seq_in_index) AS columns '
    + 'FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ? '
    + 'GROUP BY index_name ORDER BY index_name',
    [table],
  );

  return rows.map((row) => ({ name: row.name, unique: Number(row.non_unique) === 0, columns: row.columns }));
}

async function tableExists(table: string): Promise<boolean> {
  const ds = await getTestDataSource();
  const runner = ds.createQueryRunner();

  try {
    return await runner.hasTable(table);
  } finally {
    await runner.release();
  }
}

interface ColumnInfo {
  type: string;
  nullable: boolean;
}

async function columnInfo(table: string, column: string): Promise<ColumnInfo | undefined> {
  const ds = await getTestDataSource();
  const rows: Array<{ data_type: string; is_nullable: 'YES' | 'NO' }> = await ds.query(
    'SELECT data_type AS data_type, is_nullable AS is_nullable FROM information_schema.columns '
    + 'WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?',
    [table, column],
  );

  return rows[0] && { type: rows[0].data_type, nullable: rows[0].is_nullable === 'YES' };
}

describe('Repositories migrations (real MySQL)', () => {
  it('create the five tables with their indexes', async () => {
    expect(await indexesOf('repositories')).toEqual([
      { name: 'idx_repositories_user_id_added_at', unique: false, columns: 'user_id,added_at' },
      { name: 'idx_repositories_user_id_github_id', unique: true, columns: 'user_id,github_id' },
      { name: 'idx_repositories_user_id_integration_id', unique: false, columns: 'user_id,integration_id' },
      { name: 'idx_repositories_user_id_owner_name', unique: false, columns: 'user_id,owner,name' },
      { name: 'PRIMARY', unique: true, columns: 'id' },
    ]);
    expect(await indexesOf('repositories_sources')).toEqual([
      { name: 'idx_repositories_sources_repository_id_source_key', unique: true, columns: 'repository_id,source_key' },
      { name: 'idx_repositories_sources_user_id_source_key_page', unique: false, columns: 'user_id,source_key,page' },
      { name: 'PRIMARY', unique: true, columns: 'id' },
    ]);
    expect(await indexesOf('repositories_source_pages')).toEqual([
      { name: 'idx_repositories_source_pages_user_id_source_key_page', unique: true, columns: 'user_id,source_key,page' },
      { name: 'PRIMARY', unique: true, columns: 'id' },
    ]);
    expect(await indexesOf('repositories_sync_states')).toEqual([
      { name: 'PRIMARY', unique: true, columns: 'user_id' },
    ]);
    expect(await indexesOf('repositories_source_statuses')).toEqual([
      { name: 'idx_repositories_source_statuses_user_id_source_key', unique: true, columns: 'user_id,source_key' },
      { name: 'PRIMARY', unique: true, columns: 'id' },
    ]);
  });

  it('have no physical foreign key', async () => {
    const ds = await getTestDataSource();
    const rows: unknown[] = await ds.query(
      'SELECT constraint_name FROM information_schema.referential_constraints '
      + "WHERE constraint_schema = DATABASE() AND table_name LIKE 'repositories%'",
    );

    expect(rows).toEqual([]);
  });

  it('run down and up again', async () => {
    const ds = await getTestDataSource();
    const runner = ds.createQueryRunner();

    try {
      for (const [table, migration] of [...MIGRATIONS].reverse()) {
        await migration.down(runner);
        expect(await tableExists(table)).toBe(false);
      }
      for (const [table, migration] of MIGRATIONS) {
        await migration.up(runner);
        expect(await tableExists(table)).toBe(true);
      }
    } finally {
      await runner.release();
    }

    // `repositories` just came back bare (see `PROVIDER_MIGRATION`'s comment): re-apply the
    // later ALTER so the rest of the run (and any other `.db-spec.ts` sharing this worker's
    // schema) sees the same `repositories` shape `globalSetup` migrated. This needs its own,
    // never-before-used `QueryRunner`: the `runner` above just dropped and recreated
    // `repositories` on itself, and TypeORM's per-`QueryRunner` table cache (`loadedTables`,
    // populated by `dropTable`/`getCachedTable`) is never invalidated by a drop — reusing
    // `runner` here would read that stale, pre-drop `Table` (which already believed `provider`
    // existed as `NOT NULL`) instead of the real, freshly bare table, and silently skip the
    // `CHANGE` to `NOT NULL` that follows the backfill.
    const providerRunner = ds.createQueryRunner();

    try {
      await PROVIDER_MIGRATION.up(providerRunner);
      expect(await columnInfo('repositories', 'provider')).toEqual({ type: 'varchar', nullable: false });
    } finally {
      await providerRunner.release();
    }

    expect((await indexesOf('repositories')).map((index) => index.name)).toContain('idx_repositories_user_id_github_id');
  });
});

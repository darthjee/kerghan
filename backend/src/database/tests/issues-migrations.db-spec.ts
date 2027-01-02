import type { MigrationInterface } from 'typeorm';
import { getTestDataSource } from './db-tier/db-tier.js';
import { IssuesCreateIssuesProjects20261120120027 } from '../migrations/20261120120027-issues-create-issues-projects.js';
import { IssuesCreateIssues20261120120028 } from '../migrations/20261120120028-issues-create-issues.js';
import { IssuesCreateIssuesGithubLinks20261120120029 } from '../migrations/20261120120029-issues-create-issues-github-links.js';
import { IssuesCreateIssuesPendingWrites20261120120030 } from '../migrations/20261120120030-issues-create-issues-pending-writes.js';
import { IssuesCreateIssuesLabels20261227120033 } from '../migrations/20261227120033-issues-create-issues-labels.js';
import { IssuesCreateIssuesSubIssues20261227120034 } from '../migrations/20261227120034-issues-create-issues-sub-issues.js';
import { IssuesCreateIssuesImports20261227120035 } from '../migrations/20261227120035-issues-create-issues-imports.js';
import { IssuesCreateIssuesImportSkips20261227120036 } from '../migrations/20261227120036-issues-create-issues-import-skips.js';
import { IssuesCreateIssuesClaims20261230120037 } from '../migrations/20261230120037-issues-create-issues-claims.js';
import { IssuesCreateQueues20261231120038 } from '../migrations/20261231120038-issues-create-queues.js';

const MIGRATIONS: Array<[string, MigrationInterface]> = [
  ['issues_projects', new IssuesCreateIssuesProjects20261120120027()],
  ['issues', new IssuesCreateIssues20261120120028()],
  ['issues_github_links', new IssuesCreateIssuesGithubLinks20261120120029()],
  ['issues_pending_writes', new IssuesCreateIssuesPendingWrites20261120120030()],
  ['issues_labels', new IssuesCreateIssuesLabels20261227120033()],
  ['issues_sub_issues', new IssuesCreateIssuesSubIssues20261227120034()],
  ['issues_imports', new IssuesCreateIssuesImports20261227120035()],
  ['issues_import_skips', new IssuesCreateIssuesImportSkips20261227120036()],
  ['issues_claims', new IssuesCreateIssuesClaims20261230120037()],
];

const QUEUE_TABLES = ['issues_queues', 'issues_queue_entries'];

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

describe('Issues migrations (real MySQL)', () => {
  it('create the tables with their indexes', async () => {
    expect(await indexesOf('issues_projects')).toEqual([
      { name: 'idx_issues_projects_user_id_name_deleted_token', unique: true, columns: 'user_id,name,deleted_token' },
      {
        name: 'idx_issues_projects_user_id_repository_id_deleted_token',
        unique: true,
        columns: 'user_id,repository_id,deleted_token',
      },
      { name: 'idx_issues_projects_uuid', unique: true, columns: 'uuid' },
      { name: 'PRIMARY', unique: true, columns: 'id' },
    ]);
    expect(await indexesOf('issues')).toEqual([
      { name: 'idx_issues_project_id_state_created_at', unique: false, columns: 'project_id,state,created_at' },
      { name: 'idx_issues_uuid', unique: true, columns: 'uuid' },
      { name: 'PRIMARY', unique: true, columns: 'id' },
    ]);
    expect(await indexesOf('issues_github_links')).toEqual([
      { name: 'idx_issues_github_links_issue_id', unique: true, columns: 'issue_id' },
      { name: 'idx_issues_github_links_user_id_github_issue_id', unique: true, columns: 'user_id,github_issue_id' },
      { name: 'PRIMARY', unique: true, columns: 'id' },
    ]);
    expect(await indexesOf('issues_pending_writes')).toEqual([
      { name: 'idx_issues_pending_writes_link_id', unique: true, columns: 'link_id' },
      { name: 'PRIMARY', unique: true, columns: 'id' },
    ]);
    expect(await indexesOf('issues_sub_issues')).toEqual([
      { name: 'idx_issues_sub_issues_child', unique: true, columns: 'child_issue_id' },
      { name: 'idx_issues_sub_issues_parent', unique: false, columns: 'parent_issue_id' },
      { name: 'PRIMARY', unique: true, columns: 'id' },
    ]);
    expect(await indexesOf('issues_imports')).toEqual([
      { name: 'idx_issues_imports_project_id', unique: true, columns: 'project_id' },
      { name: 'PRIMARY', unique: true, columns: 'id' },
    ]);
    expect(await indexesOf('issues_import_skips')).toEqual([
      { name: 'idx_issues_import_skips_project_id_github_issue_id', unique: true, columns: 'project_id,github_issue_id' },
      { name: 'PRIMARY', unique: true, columns: 'id' },
    ]);
    expect(await indexesOf('issues_claims')).toEqual([
      { name: 'idx_issues_claims_issue_id', unique: true, columns: 'issue_id' },
      { name: 'idx_issues_claims_uuid', unique: true, columns: 'uuid' },
      { name: 'PRIMARY', unique: true, columns: 'id' },
    ]);
  });

  it('create the queue tables with their indexes', async () => {
    expect(await indexesOf('issues_queues')).toEqual([
      { name: 'idx_issues_queues_user_id_name', unique: true, columns: 'user_id,name' },
      { name: 'idx_issues_queues_uuid', unique: true, columns: 'uuid' },
      { name: 'PRIMARY', unique: true, columns: 'id' },
    ]);
    expect(await indexesOf('issues_queue_entries')).toEqual([
      { name: 'idx_issues_queue_entries_issue_id', unique: false, columns: 'issue_id' },
      { name: 'idx_issues_queue_entries_queue_id_issue_id', unique: true, columns: 'queue_id,issue_id' },
      { name: 'idx_issues_queue_entries_queue_id_position', unique: true, columns: 'queue_id,position' },
      { name: 'PRIMARY', unique: true, columns: 'id' },
    ]);
  });

  it('drop the queue tables, entries first, and create them again', async () => {
    const ds = await getTestDataSource();
    const runner = ds.createQueryRunner();
    const migration = new IssuesCreateQueues20261231120038();
    const dropped: string[] = [];
    const dropTable = runner.dropTable.bind(runner);

    jest.spyOn(runner, 'dropTable').mockImplementation(async (table) => {
      dropped.push(String(table));
      await dropTable(table);
    });

    try {
      await migration.down(runner);
      expect(dropped).toEqual([...QUEUE_TABLES].reverse());
      for (const table of QUEUE_TABLES) {
        expect(await tableExists(table)).toBe(false);
      }
      await migration.up(runner);
      for (const table of QUEUE_TABLES) {
        expect(await tableExists(table)).toBe(true);
      }
    } finally {
      await runner.release();
    }
  });

  it('keep every index name within MySQL\'s 64 characters', async () => {
    const tables = [...MIGRATIONS.map(([table]) => table), ...QUEUE_TABLES];
    const names = (await Promise.all(tables.map((table) => indexesOf(table)))).flat().map((index) => index.name);

    expect(Math.max(...names.map((name) => name.length))).toBeLessThanOrEqual(64);
  });

  it('have no physical foreign key', async () => {
    const ds = await getTestDataSource();
    const rows: unknown[] = await ds.query(
      'SELECT constraint_name FROM information_schema.referential_constraints '
      + "WHERE constraint_schema = DATABASE() AND table_name LIKE 'issues%'",
    );

    expect(rows).toEqual([]);
  });

  it('give no column a database timestamp default and make the marker payload-free', async () => {
    const ds = await getTestDataSource();
    const rows: Array<{ table_name: string; column_name: string }> = await ds.query(
      'SELECT table_name AS table_name, column_name AS column_name FROM information_schema.columns '
      + "WHERE table_schema = DATABASE() AND table_name LIKE 'issues%' AND column_default LIKE 'CURRENT_TIMESTAMP%'",
    );
    const marker: Array<{ column_name: string }> = await ds.query(
      'SELECT column_name AS column_name FROM information_schema.columns '
      + "WHERE table_schema = DATABASE() AND table_name = 'issues_pending_writes' ORDER BY ordinal_position",
    );

    expect(rows).toEqual([]);
    expect(marker.map((row) => row.column_name)).toEqual(['id', 'link_id', 'revision', 'marked_at', 'updated_at']);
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

    expect((await indexesOf('issues_projects')).map((index) => index.name)).toContain('idx_issues_projects_uuid');
  });
});

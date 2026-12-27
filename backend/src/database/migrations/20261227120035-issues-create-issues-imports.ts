import type { MigrationInterface, QueryRunner, TableColumnOptions } from 'typeorm';
import { Table, TableIndex } from 'typeorm';
import { idColumn } from './helpers.js';

const TABLE_NAME = 'issues_imports';

const COLUMNS: TableColumnOptions[] = [
  idColumn(),
  { name: 'project_id', type: 'int' },
  { name: 'state', type: 'varchar', length: '16' },
  { name: 'imported', type: 'int', default: 0 },
  { name: 'skipped', type: 'int', default: 0 },
  { name: 'cap_reached', type: 'tinyint', default: 0 },
  { name: 'failure_reason', type: 'varchar', length: '32', isNullable: true },
  { name: 'retry_at', type: 'datetime', isNullable: true },
  { name: 'started_at', type: 'datetime' },
  { name: 'finished_at', type: 'datetime', isNullable: true },
  { name: 'heartbeat_at', type: 'datetime' },
  { name: 'claimed_at', type: 'datetime', isNullable: true },
];

export const ISSUES_IMPORTS_INDEXES: TableIndex[] = [
  new TableIndex({ name: 'idx_issues_imports_project_id', columnNames: ['project_id'], isUnique: true }),
];

/**
 * Creates `issues_imports`: the state of a project's bulk import of open GitHub issues, one row per
 * project (see `docs/agents/specs/next-workable-issue/import.md#execution`). `project_id` is a
 * logical FK only. `down` drops the table.
 */
export class IssuesCreateIssuesImports20261227120035 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(new Table({ name: TABLE_NAME, columns: COLUMNS }), true);

    for (const index of ISSUES_IMPORTS_INDEXES) {
      await queryRunner.createIndex(TABLE_NAME, index);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable(TABLE_NAME);
  }
}

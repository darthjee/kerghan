import type { MigrationInterface, QueryRunner, TableColumnOptions } from 'typeorm';
import { Table, TableIndex } from 'typeorm';
import { idColumn } from './helpers.js';

const TABLE_NAME = 'issues_dependencies';

const COLUMNS: TableColumnOptions[] = [
  idColumn(),
  { name: 'blocked_issue_id', type: 'int' },
  { name: 'blocking_issue_id', type: 'int' },
  { name: 'created_at', type: 'datetime' },
  { name: 'synced_at', type: 'datetime', isNullable: true },
  { name: 'sync_failed_reason', type: 'varchar', length: '32', isNullable: true },
];

export const ISSUES_DEPENDENCIES_INDEXES: TableIndex[] = [
  new TableIndex({
    name: 'idx_issues_dependencies_blocked_blocking',
    columnNames: ['blocked_issue_id', 'blocking_issue_id'],
    isUnique: true,
  }),
];

/**
 * Creates `issues_dependencies`: the directed "blocked by" edge between two Kerghan issues (see
 * `docs/agents/modules/issues/data-model.md#issues_dependencies`). `blocked_issue_id` and
 * `blocking_issue_id` are logical FKs only. `down` drops the table.
 */
export class IssuesCreateIssuesDependencies20261124120032 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(new Table({ name: TABLE_NAME, columns: COLUMNS }), true);

    for (const index of ISSUES_DEPENDENCIES_INDEXES) {
      await queryRunner.createIndex(TABLE_NAME, index);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable(TABLE_NAME);
  }
}

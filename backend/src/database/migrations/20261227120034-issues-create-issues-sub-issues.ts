import type { MigrationInterface, QueryRunner, TableColumnOptions } from 'typeorm';
import { Table, TableIndex } from 'typeorm';
import { idColumn } from './helpers.js';

const TABLE_NAME = 'issues_sub_issues';

const COLUMNS: TableColumnOptions[] = [
  idColumn(),
  { name: 'parent_issue_id', type: 'int' },
  { name: 'child_issue_id', type: 'int' },
  { name: 'created_at', type: 'datetime' },
  { name: 'synced_at', type: 'datetime', isNullable: true },
  { name: 'sync_failed_reason', type: 'varchar', length: '32', isNullable: true },
];

export const ISSUES_SUB_ISSUES_INDEXES: TableIndex[] = [
  new TableIndex({ name: 'idx_issues_sub_issues_child', columnNames: ['child_issue_id'], isUnique: true }),
  new TableIndex({ name: 'idx_issues_sub_issues_parent', columnNames: ['parent_issue_id'] }),
];

/**
 * Creates `issues_sub_issues`: the parent/sub-issue relationship between two Kerghan issues (see
 * `docs/agents/specs/next-workable-issue/sub-issues.md#relationship`). The unique index on
 * `child_issue_id` alone gives an issue one parent. Both issue ids are logical FKs only. `down`
 * drops the table.
 */
export class IssuesCreateIssuesSubIssues20261227120034 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(new Table({ name: TABLE_NAME, columns: COLUMNS }), true);

    for (const index of ISSUES_SUB_ISSUES_INDEXES) {
      await queryRunner.createIndex(TABLE_NAME, index);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable(TABLE_NAME);
  }
}

import type { MigrationInterface, QueryRunner, TableColumnOptions } from 'typeorm';
import { Table, TableIndex } from 'typeorm';
import { idColumn } from './helpers.js';

const TABLE_NAME = 'issues_claims';

const COLUMNS: TableColumnOptions[] = [
  idColumn(),
  { name: 'uuid', type: 'char', length: '36' },
  { name: 'issue_id', type: 'int' },
  { name: 'expires_at', type: 'datetime' },
  { name: 'created_at', type: 'datetime' },
];

export const ISSUES_CLAIMS_INDEXES: TableIndex[] = [
  new TableIndex({ name: 'idx_issues_claims_uuid', columnNames: ['uuid'], isUnique: true }),
  new TableIndex({ name: 'idx_issues_claims_issue_id', columnNames: ['issue_id'], isUnique: true }),
];

/**
 * Creates `issues_claims`: the lease a caller holds on an issue (see
 * `docs/agents/specs/next-workable-issue/next-issue.md#claims`). The unique index on `issue_id`
 * gives an issue one claim. `issue_id` is a logical FK only. `down` drops the table.
 */
export class IssuesCreateIssuesClaims20261230120037 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(new Table({ name: TABLE_NAME, columns: COLUMNS }), true);

    for (const index of ISSUES_CLAIMS_INDEXES) {
      await queryRunner.createIndex(TABLE_NAME, index);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable(TABLE_NAME);
  }
}

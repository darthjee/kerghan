import type { MigrationInterface, QueryRunner, TableColumnOptions } from 'typeorm';
import { Table, TableIndex } from 'typeorm';
import { idColumn } from './helpers.js';

const TABLE_NAME = 'issues_import_skips';

const COLUMNS: TableColumnOptions[] = [
  idColumn(),
  { name: 'project_id', type: 'int' },
  { name: 'github_issue_id', type: 'bigint' },
];

export const ISSUES_IMPORT_SKIPS_INDEXES: TableIndex[] = [
  new TableIndex({
    name: 'idx_issues_import_skips_project_id_github_issue_id',
    columnNames: ['project_id', 'github_issue_id'],
    isUnique: true,
  }),
];

/**
 * Creates `issues_import_skips`: the GitHub issues a project's imports leave out because the user
 * unlinked them (see `docs/agents/specs/next-workable-issue/import.md#unlinked-issues`).
 * `project_id` is a logical FK only. `down` drops the table.
 */
export class IssuesCreateIssuesImportSkips20261227120036 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(new Table({ name: TABLE_NAME, columns: COLUMNS }), true);

    for (const index of ISSUES_IMPORT_SKIPS_INDEXES) {
      await queryRunner.createIndex(TABLE_NAME, index);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable(TABLE_NAME);
  }
}

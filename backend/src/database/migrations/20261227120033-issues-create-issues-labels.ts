import type { MigrationInterface, QueryRunner, TableColumnOptions } from 'typeorm';
import { Table, TableColumn, TableIndex } from 'typeorm';
import { idColumn } from './helpers.js';

const TABLE_NAME = 'issues_labels';
const LINKS_TABLE_NAME = 'issues_github_links';

const COLUMNS: TableColumnOptions[] = [
  idColumn(),
  { name: 'issue_id', type: 'int' },
  { name: 'name', type: 'varchar', length: '255' },
  { name: 'name_key', type: 'varchar', length: '512', charset: 'utf8mb4', collation: 'utf8mb4_0900_bin' },
  { name: 'created_at', type: 'datetime' },
];

export const ISSUES_LABELS_INDEXES: TableIndex[] = [
  new TableIndex({
    name: 'idx_issues_labels_issue_id_name_key',
    columnNames: ['issue_id', 'name_key'],
    isUnique: true,
  }),
];

/**
 * Creates `issues_labels` and adds `issues_github_links.base_labels` (the label names as last
 * synced; `NULL` is the empty set). See `docs/agents/specs/next-workable-issue/labels.md#storage`.
 * `up` also clears the stored `etag` of every link: without it a `304` would mean "GitHub equals
 * the base" and an existing link would not pull its labels until something else changed. `down`
 * drops what `up` added; the cleared `etag` values need no restore.
 */
export class IssuesCreateIssuesLabels20261227120033 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(new Table({ name: TABLE_NAME, columns: COLUMNS }), true);

    for (const index of ISSUES_LABELS_INDEXES) {
      await queryRunner.createIndex(TABLE_NAME, index);
    }

    await queryRunner.addColumn(LINKS_TABLE_NAME, new TableColumn({ name: 'base_labels', type: 'json', isNullable: true }));
    await queryRunner.query(`UPDATE ${LINKS_TABLE_NAME} SET etag = NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn(LINKS_TABLE_NAME, 'base_labels');
    await queryRunner.dropTable(TABLE_NAME);
  }
}

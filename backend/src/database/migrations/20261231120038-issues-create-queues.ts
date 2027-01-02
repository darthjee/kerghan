import type { MigrationInterface, QueryRunner, TableColumnOptions } from 'typeorm';
import { Table, TableIndex } from 'typeorm';
import { idColumn } from './helpers.js';

const QUEUES_TABLE = 'issues_queues';
const ENTRIES_TABLE = 'issues_queue_entries';

const QUEUE_COLUMNS: TableColumnOptions[] = [
  idColumn(),
  { name: 'uuid', type: 'char', length: '36' },
  { name: 'user_id', type: 'int' },
  { name: 'name', type: 'varchar', length: '100' },
  { name: 'created_at', type: 'datetime' },
  { name: 'updated_at', type: 'datetime' },
];

const ENTRY_COLUMNS: TableColumnOptions[] = [
  idColumn(),
  { name: 'queue_id', type: 'int' },
  { name: 'issue_id', type: 'int' },
  { name: 'position', type: 'int' },
  { name: 'created_at', type: 'datetime' },
];

export const ISSUES_QUEUES_INDEXES: TableIndex[] = [
  new TableIndex({ name: 'idx_issues_queues_uuid', columnNames: ['uuid'], isUnique: true }),
  new TableIndex({ name: 'idx_issues_queues_user_id_name', columnNames: ['user_id', 'name'], isUnique: true }),
];

export const ISSUES_QUEUE_ENTRIES_INDEXES: TableIndex[] = [
  new TableIndex({ name: 'idx_issues_queue_entries_queue_id_issue_id', columnNames: ['queue_id', 'issue_id'], isUnique: true }),
  new TableIndex({ name: 'idx_issues_queue_entries_queue_id_position', columnNames: ['queue_id', 'position'], isUnique: true }),
  new TableIndex({ name: 'idx_issues_queue_entries_issue_id', columnNames: ['issue_id'] }),
];

/**
 * Creates `issues_queues` and `issues_queue_entries`: the per-user ordered queues of issues (see
 * `docs/agents/specs/issue-queues/data-model.md`). `user_id`, `queue_id` and `issue_id` are logical
 * FKs only. `down` drops the entries table, then the queues table.
 */
export class IssuesCreateQueues20261231120038 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await this.#create(queryRunner, QUEUES_TABLE, QUEUE_COLUMNS, ISSUES_QUEUES_INDEXES);
    await this.#create(queryRunner, ENTRIES_TABLE, ENTRY_COLUMNS, ISSUES_QUEUE_ENTRIES_INDEXES);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable(ENTRIES_TABLE);
    await queryRunner.dropTable(QUEUES_TABLE);
  }

  async #create(queryRunner: QueryRunner, name: string, columns: TableColumnOptions[], indexes: TableIndex[]): Promise<void> {
    await queryRunner.createTable(new Table({ name, columns }), true);

    for (const index of indexes) {
      await queryRunner.createIndex(name, index);
    }
  }
}

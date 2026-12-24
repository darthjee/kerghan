import type { MigrationInterface, QueryRunner } from 'typeorm';
import { TableColumn } from 'typeorm';

const TABLE_NAME = 'repositories';

/**
 * Adds `provider` (`varchar(32)`) to `repositories`: which remote system a
 * row is backed by (see `src/repositories/types/repository-provider.ts`).
 * Every existing row is backfilled to `'github'` — every repository today is
 * GitHub-backed, so this is total and lossless. The column is added
 * nullable, backfilled, then made NOT NULL (no default: the writing code
 * always sets it explicitly going forward), mirroring
 * `AuthAddUsersStatus20261017120020`.
 */
export class RepositoriesAddProvider20261124120031 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      TABLE_NAME,
      new TableColumn({ name: 'provider', type: 'varchar', length: '32', isNullable: true }),
    );

    await queryRunner.query(`UPDATE ${TABLE_NAME} SET provider = 'github'`);

    await queryRunner.changeColumn(
      TABLE_NAME,
      'provider',
      new TableColumn({ name: 'provider', type: 'varchar', length: '32', isNullable: false }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn(TABLE_NAME, 'provider');
  }
}

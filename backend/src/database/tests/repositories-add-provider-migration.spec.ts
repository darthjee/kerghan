import type { QueryRunner, TableColumn } from 'typeorm';
import { RepositoriesAddProvider20261124120031 } from '../migrations/20261124120031-repositories-add-provider.js';

interface FakeQueryRunner {
  addColumn: jest.Mock;
  changeColumn: jest.Mock;
  dropColumn: jest.Mock;
  query: jest.Mock;
}

function fakeQueryRunner(): FakeQueryRunner {
  return {
    addColumn: jest.fn().mockResolvedValue(undefined),
    changeColumn: jest.fn().mockResolvedValue(undefined),
    dropColumn: jest.fn().mockResolvedValue(undefined),
    query: jest.fn().mockResolvedValue(undefined),
  };
}

describe('RepositoriesAddProvider20261124120031', () => {
  const migration = new RepositoriesAddProvider20261124120031();

  describe('up', () => {
    let runner: FakeQueryRunner;

    beforeEach(async () => {
      runner = fakeQueryRunner();
      await migration.up(runner as unknown as QueryRunner);
    });

    it('adds the provider column as a nullable varchar(32) first', () => {
      const [table, column] = runner.addColumn.mock.calls[0] as [string, TableColumn];

      expect(table).toBe('repositories');
      expect(column).toMatchObject({ name: 'provider', type: 'varchar', length: '32', isNullable: true });
    });

    it('backfills every pre-existing row to github', () => {
      expect(runner.query).toHaveBeenCalledWith('UPDATE repositories SET provider = \'github\'');
    });

    it('makes the column NOT NULL, without a default, after the backfill', () => {
      const [table, name, column] = runner.changeColumn.mock.calls[0] as [string, string, TableColumn];

      expect(table).toBe('repositories');
      expect(name).toBe('provider');
      expect(column).toMatchObject({ name: 'provider', type: 'varchar', length: '32', isNullable: false });
      expect(column.default).toBeUndefined();
      expect(runner.query.mock.invocationCallOrder[0])
        .toBeLessThan(runner.changeColumn.mock.invocationCallOrder[0]);
      expect(runner.addColumn.mock.invocationCallOrder[0])
        .toBeLessThan(runner.query.mock.invocationCallOrder[0]);
    });
  });

  describe('down', () => {
    it('drops the provider column', async () => {
      const runner = fakeQueryRunner();

      await migration.down(runner as unknown as QueryRunner);

      expect(runner.dropColumn).toHaveBeenCalledWith('repositories', 'provider');
    });
  });
});

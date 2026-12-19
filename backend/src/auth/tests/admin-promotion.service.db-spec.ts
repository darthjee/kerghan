import { DataSource, Repository } from 'typeorm';
import { openEntityDataSource } from '../../database/tests/db-tier/db-tier.js';
import { AdminPromotionService } from '../admin-promotion.service.js';
import { DefaultUserConfig } from '../default-user.config.js';
import { User } from '../entities/user.entity.js';
import { ENABLED_DEFAULT_USER_SETTINGS } from './support/default-user-service-harness.js';

async function insertUser(ds: DataSource, username: string, status = 'approved', isAdmin = false): Promise<number> {
  const result: { insertId: number } = await ds.query(
    'INSERT INTO auth_users (username, email, password_digest, status, is_admin) VALUES (?, ?, ?, ?, ?)',
    [username, `${username}@kerghan.test`, 'digest', status, isAdmin],
  );

  return result.insertId;
}

describe('AdminPromotionService (real MySQL)', () => {
  let ds: DataSource;
  let repo: Repository<User>;
  let service: AdminPromotionService;

  beforeAll(async () => {
    ds = await openEntityDataSource([User]);
    repo = ds.getRepository(User);
    service = new AdminPromotionService(repo, new DefaultUserConfig(ENABLED_DEFAULT_USER_SETTINGS));
  });

  afterAll(() => ds.destroy());

  it('matches the username by the column collation and returns the stored username', async () => {
    const id = await insertUser(ds, 'Cárol-db');

    await expect(service.promote('carol-DB')).resolves.toEqual({ outcome: 'promoted', username: 'Cárol-db' });
    await expect(repo.findOneBy({ id })).resolves.toMatchObject({ isAdmin: true, status: 'approved' });
  });

  it('recognises the default user by id across case and accent differences', async () => {
    const id = await insertUser(ds, 'ÁDMIN');

    await expect(service.promote('admin')).resolves.toEqual({ outcome: 'default_user', username: 'ÁDMIN' });
    await expect(repo.findOneBy({ id })).resolves.toMatchObject({ isAdmin: false });
  });

  it('approves and promotes a pending user in one write', async () => {
    const id = await insertUser(ds, 'pending-db', 'pending');

    await expect(service.promote('pending-db')).resolves.toEqual({
      outcome: 'approved_and_promoted',
      username: 'pending-db',
    });
    await expect(repo.findOneBy({ id })).resolves.toMatchObject({ isAdmin: true, status: 'approved' });
  });

  it('affects no row when the status in the condition is stale', async () => {
    const id = await insertUser(ds, 'raced-db', 'denied');
    const result = await repo.update({ id, status: 'pending' }, { isAdmin: true, status: 'approved' });

    expect(result.affected).toBe(0);
    await expect(repo.findOneBy({ id })).resolves.toMatchObject({ isAdmin: false, status: 'denied' });
  });

  it('returns conflict when the status changes between the read and the write', async () => {
    const id = await insertUser(ds, 'conflict-db', 'pending');
    const original = repo.findOneBy.bind(repo);
    const spy = jest.spyOn(repo, 'findOneBy').mockImplementationOnce(async (where) => {
      const user = await original(where);

      await ds.query("UPDATE auth_users SET status = 'denied' WHERE id = ?", [id]);

      return user;
    });

    await expect(service.promote('conflict-db')).resolves.toEqual({ outcome: 'conflict', username: 'conflict-db' });
    await expect(repo.findOneBy({ id })).resolves.toMatchObject({ isAdmin: false, status: 'denied' });
    spy.mockRestore();
  });
});

import { AdminPromotionService } from '../admin-promotion.service.js';
import { DefaultUserConfig, DefaultUserSettings } from '../default-user.config.js';
import { User } from '../entities/user.entity.js';
import { createInMemoryRepo } from './support/in-memory-repo.js';
import { ENABLED_DEFAULT_USER_SETTINGS } from './support/default-user-service-harness.js';
import { useInsensitiveUsernameCollation } from './support/default-user-e2e.js';

type Repo = ReturnType<typeof createInMemoryRepo<User>>;

const DISABLED: DefaultUserSettings = { ...ENABLED_DEFAULT_USER_SETTINGS, enabled: false };

let userRepo: Repo;

function build(settings: DefaultUserSettings = ENABLED_DEFAULT_USER_SETTINGS): AdminPromotionService {
  return new AdminPromotionService(userRepo as never, new DefaultUserConfig(settings));
}

async function seed(attrs: Partial<User>): Promise<User> {
  return userRepo.save(userRepo.create({
    email: `${attrs.username}@kerghan.test`,
    passwordDigest: 'digest',
    isAdmin: false,
    status: 'approved',
    ...attrs,
  }));
}

describe('AdminPromotionService#promote', () => {
  beforeEach(() => {
    userRepo = createInMemoryRepo<User>();
  });

  it('returns not_found for an unknown user and writes nothing', async () => {
    const update = jest.spyOn(userRepo, 'update');

    await expect(build().promote('ghost')).resolves.toEqual({ outcome: 'not_found' });
    expect(update).not.toHaveBeenCalled();
  });

  it('promotes an approved non-admin', async () => {
    await seed({ username: 'bob' });

    await expect(build().promote('bob')).resolves.toEqual({ outcome: 'promoted', username: 'bob' });
    expect(userRepo.rows[0]).toMatchObject({ isAdmin: true, status: 'approved' });
  });

  it('approves and promotes a pending user', async () => {
    await seed({ username: 'bob', status: 'pending' });

    await expect(build().promote('bob')).resolves.toEqual({ outcome: 'approved_and_promoted', username: 'bob' });
    expect(userRepo.rows[0]).toMatchObject({ isAdmin: true, status: 'approved' });
  });

  it('approves and promotes a pending user that already has isAdmin set', async () => {
    await seed({ username: 'bob', status: 'pending', isAdmin: true });

    await expect(build().promote('bob')).resolves.toEqual({ outcome: 'approved_and_promoted', username: 'bob' });
    expect(userRepo.rows[0]).toMatchObject({ isAdmin: true, status: 'approved' });
  });

  it('refuses a denied user and leaves it unchanged', async () => {
    await seed({ username: 'bob', status: 'denied' });

    await expect(build().promote('bob')).resolves.toEqual({ outcome: 'denied', username: 'bob' });
    expect(userRepo.rows[0]).toMatchObject({ isAdmin: false, status: 'denied' });
  });

  it('refuses a denied user even when it is already an admin', async () => {
    await seed({ username: 'bob', status: 'denied', isAdmin: true });

    await expect(build().promote('bob')).resolves.toEqual({ outcome: 'denied', username: 'bob' });
  });

  it('reports an approved admin as already_admin without writing', async () => {
    await seed({ username: 'bob', isAdmin: true });
    const update = jest.spyOn(userRepo, 'update');

    await expect(build().promote('bob')).resolves.toEqual({ outcome: 'already_admin', username: 'bob' });
    expect(update).not.toHaveBeenCalled();
  });

  it('reports the default user as already_admin when it is an approved admin', async () => {
    await seed({ username: 'admin', isAdmin: true });

    await expect(build().promote('admin')).resolves.toEqual({ outcome: 'already_admin', username: 'admin' });
  });

  it('refuses the default user when it is not an admin, without writing', async () => {
    await seed({ username: 'admin' });
    const update = jest.spyOn(userRepo, 'update');

    await expect(build().promote('admin')).resolves.toEqual({ outcome: 'default_user', username: 'admin' });
    expect(update).not.toHaveBeenCalled();
  });

  it('matches the default user by id, even with a different case and accent', async () => {
    useInsensitiveUsernameCollation(userRepo as never);
    await seed({ username: 'ÁDMIN' });

    await expect(build().promote('admin')).resolves.toEqual({ outcome: 'default_user', username: 'ÁDMIN' });
    expect(userRepo.rows[0].isAdmin).toBe(false);
  });

  it('returns the stored username, not the requested one', async () => {
    useInsensitiveUsernameCollation(userRepo as never);
    await seed({ username: 'Bób' });

    await expect(build().promote('bob')).resolves.toEqual({ outcome: 'promoted', username: 'Bób' });
  });

  it('does not treat the default username as special while the feature is disabled', async () => {
    await seed({ username: 'admin' });

    await expect(build(DISABLED).promote('admin')).resolves.toEqual({ outcome: 'promoted', username: 'admin' });
    expect(userRepo.rows[0].isAdmin).toBe(true);
  });

  it('promotes another user while the default user exists', async () => {
    await seed({ username: 'admin', isAdmin: true });
    await seed({ username: 'bob' });

    await expect(build().promote('bob')).resolves.toEqual({ outcome: 'promoted', username: 'bob' });
  });

  it('returns conflict when the status changed in between, writing nothing else', async () => {
    await seed({ username: 'bob', status: 'pending' });
    const original = userRepo.update;
    const update = jest.spyOn(userRepo, 'update').mockImplementation(async (criteria, partial) => {
      userRepo.rows[0].status = 'denied';

      return original(criteria, partial);
    });

    await expect(build().promote('bob')).resolves.toEqual({ outcome: 'conflict', username: 'bob' });
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith(
      { id: userRepo.rows[0].id, status: 'pending' },
      { isAdmin: true, status: 'approved' },
    );
    expect(userRepo.rows[0]).toMatchObject({ isAdmin: false, status: 'denied' });
  });
});

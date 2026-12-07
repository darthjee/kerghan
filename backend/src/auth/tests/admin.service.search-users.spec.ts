import { ILike } from 'typeorm';
import { User } from '../entities/user.entity.js';
import { AdminServiceHarness, buildAdminServiceHarness } from './support/admin-service-harness.js';

describe('AdminService', () => {
  let ctx: AdminServiceHarness;

  beforeEach(() => {
    ctx = buildAdminServiceHarness();
  });

  describe('searchUsers', () => {
    describe('when no query is given', () => {
      it('returns every user', async () => {
        const users = [{ id: 1 } as User, { id: 2 } as User];
        ctx.userRepository.find.mockResolvedValue(users);

        await expect(ctx.service.searchUsers()).resolves.toBe(users);
        expect(ctx.userRepository.find).toHaveBeenCalledWith();
      });
    });

    describe('when a query is given', () => {
      it('matches case-insensitively against username or email', async () => {
        const users = [{ id: 1, username: 'darthjee' } as User];
        ctx.userRepository.find.mockResolvedValue(users);

        const result = await ctx.service.searchUsers('darth');

        expect(result).toBe(users);
        expect(ctx.userRepository.find).toHaveBeenCalledWith({
          where: [{ username: ILike('%darth%') }, { email: ILike('%darth%') }],
        });
      });
    });

    describe('when only a status is given', () => {
      it('filters by that status', async () => {
        const users = [{ id: 1, status: 'pending' } as User];
        ctx.userRepository.find.mockResolvedValue(users);

        await expect(ctx.service.searchUsers(undefined, 'pending')).resolves.toBe(users);
        expect(ctx.userRepository.find).toHaveBeenCalledWith({ where: { status: 'pending' } });
      });
    });

    describe('when both a query and a status are given', () => {
      it('ANDs the status into every username/email branch', async () => {
        ctx.userRepository.find.mockResolvedValue([]);

        await ctx.service.searchUsers('darth', 'denied');

        expect(ctx.userRepository.find).toHaveBeenCalledWith({
          where: [
            { username: ILike('%darth%'), status: 'denied' },
            { email: ILike('%darth%'), status: 'denied' },
          ],
        });
      });
    });
  });
});

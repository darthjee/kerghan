import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { ErrorCodes } from '../../core/error-codes.js';
import { CANNOT_DENY_SELF_MESSAGE, USER_NOT_PENDING_MESSAGE } from '../admin.service.js';
import { User, UserStatus } from '../entities/user.entity.js';
import { AdminServiceHarness, buildAdminServiceHarness } from './support/admin-service-harness.js';
import { defaultUserServiceDouble, expectDefaultUserManaged } from './support/default-user-service-double.js';

describe('AdminService', () => {
  let ctx: AdminServiceHarness;

  beforeEach(() => {
    ctx = buildAdminServiceHarness();
  });

  describe('approve / deny', () => {
    let rows: Map<number, User>;

    // A stateful stand-in for the repository: `findOneBy` reads the current
    // row (a copy, like a fresh DB read) and `update` applies the partial to
    // every row matching all criteria, resolving `{ affected }`.
    function seed(...users: Partial<User>[]): void {
      rows = new Map(users.map((user) => [user.id as number, { ...user } as User]));
      ctx.userRepository.findOneBy.mockImplementation(async ({ id }: { id: number }) => {
        const row = rows.get(id);

        return row ? { ...row } : null;
      });
      ctx.userRepository.update.mockImplementation(async (criteria: Partial<User>, partial: Partial<User>) => {
        const matching = [...rows.values()].filter((row) =>
          Object.entries(criteria).every(([key, value]) => (row as never)[key] === value),
        );
        matching.forEach((row) => Object.assign(row, partial));

        return { affected: matching.length };
      });
    }

    async function expectUnprocessable(promise: Promise<unknown>, code: string, message: string): Promise<void> {
      const error = await promise.then(
        () => { throw new Error('expected a 422 rejection'); },
        (rejection: unknown) => rejection,
      );

      expect(error).toBeInstanceOf(UnprocessableEntityException);
      expect((error as UnprocessableEntityException).getResponse()).toEqual({ code, message });
    }

    describe('approveUser', () => {
      describe('when the user is pending', () => {
        beforeEach(() => seed({ id: 1, status: UserStatus.PENDING }));

        it('approves the user and returns the reloaded row', async () => {
          await expect(ctx.service.approveUser(1)).resolves.toEqual(expect.objectContaining({ id: 1, status: 'approved' }));
          expect(rows.get(1)!.status).toBe('approved');
        });

        it('guards the write on the pending status', async () => {
          await ctx.service.approveUser(1);

          expect(ctx.userRepository.update).toHaveBeenCalledWith({ id: 1, status: 'pending' }, { status: 'approved' });
        });

        it('leaves the user\'s sessions untouched', async () => {
          await ctx.service.approveUser(1);

          expect(ctx.tokenService.revokeUserTokens).not.toHaveBeenCalled();
        });
      });

      it.each([UserStatus.APPROVED, UserStatus.DENIED])(
        'rejects a %s user with 422 USER_NOT_PENDING, changing nothing',
        async (status) => {
          seed({ id: 1, status });

          await expectUnprocessable(ctx.service.approveUser(1), ErrorCodes.USER_NOT_PENDING, USER_NOT_PENDING_MESSAGE);
          expect(rows.get(1)!.status).toBe(status);
        },
      );

      it('rejects with 422 when the user stops being pending before the write (concurrent deny)', async () => {
        seed({ id: 1, status: UserStatus.PENDING });
        ctx.userRepository.update.mockResolvedValueOnce({ affected: 0 });

        await expectUnprocessable(ctx.service.approveUser(1), ErrorCodes.USER_NOT_PENDING, USER_NOT_PENDING_MESSAGE);
      });

      it('rejects an unknown user with NotFoundException', async () => {
        seed();

        await expect(ctx.service.approveUser(404)).rejects.toThrow(NotFoundException);
        expect(ctx.userRepository.update).not.toHaveBeenCalled();
      });
    });

    describe('denyUser', () => {
      const adminId = 9;

      it.each([UserStatus.PENDING, UserStatus.APPROVED, UserStatus.DENIED])(
        'denies a %s user and revokes its tokens with admin_denied',
        async (status) => {
          seed({ id: 1, status }, { id: adminId, status: UserStatus.APPROVED });

          await expect(ctx.service.denyUser(1, adminId)).resolves.toEqual(expect.objectContaining({ id: 1, status: 'denied' }));
          expect(rows.get(1)!.status).toBe('denied');
          expect(ctx.tokenService.revokeUserTokens).toHaveBeenCalledWith(1, 'admin_denied');
        },
      );

      it('rejects an unknown user with NotFoundException, revoking nothing', async () => {
        seed();

        await expect(ctx.service.denyUser(404, adminId)).rejects.toThrow(NotFoundException);
        expect(ctx.userRepository.update).not.toHaveBeenCalled();
        expect(ctx.tokenService.revokeUserTokens).not.toHaveBeenCalled();
      });

      it('rejects the caller\'s own account with 422 CANNOT_DENY_SELF, changing nothing', async () => {
        seed({ id: adminId, status: UserStatus.APPROVED });

        await expectUnprocessable(ctx.service.denyUser(adminId, adminId), ErrorCodes.CANNOT_DENY_SELF, CANNOT_DENY_SELF_MESSAGE);
        expect(rows.get(adminId)!.status).toBe('approved');
        expect(ctx.tokenService.revokeUserTokens).not.toHaveBeenCalled();
      });

      describe('when the target is the default user (feature enabled)', () => {
        beforeEach(() => {
          ctx.buildService(defaultUserServiceDouble(7));
          seed({ id: 7, status: UserStatus.APPROVED });
        });

        it('rejects with 409 DEFAULT_USER_MANAGED, changing nothing', async () => {
          await expectDefaultUserManaged(ctx.service.denyUser(7, adminId));

          expect(rows.get(7)!.status).toBe('approved');
          expect(ctx.tokenService.revokeUserTokens).not.toHaveBeenCalled();
        });

        it('answers 409 rather than 422 when the caller is also the default user', async () => {
          await expectDefaultUserManaged(ctx.service.denyUser(7, 7));
        });
      });
    });
  });
});

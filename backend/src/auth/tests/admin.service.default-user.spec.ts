import { BadRequestException, NotFoundException } from '@nestjs/common';
import { User } from '../entities/user.entity.js';
import { AdminServiceHarness, buildAdminServiceHarness } from './support/admin-service-harness.js';
import { defaultUserServiceDouble, expectDefaultUserManaged } from './support/default-user-service-double.js';

describe('AdminService', () => {
  let ctx: AdminServiceHarness;

  beforeEach(() => {
    ctx = buildAdminServiceHarness();
  });

  describe('when the target is the default user (feature enabled)', () => {
    const users = new Map<number, User>([
      [7, { id: 7, username: 'Admin', email: 'admin@kerghan.local' } as User],
      [1, { id: 1, username: 'darthjee', email: 'darthjee@example.com' } as User],
    ]);

    beforeEach(() => {
      ctx.buildService(defaultUserServiceDouble(7));
      ctx.userRepository.findOneBy.mockImplementation(async ({ id }: { id: number }) => users.get(id) ?? null);
      ctx.passwordResetService.issueToken.mockResolvedValue({ token: 't', resetUrl: 'http://localhost/#/r?token=t' });
      ctx.mailService.sendEmailTemplate.mockResolvedValue({ status: 'sent' });
    });

    describe('editUser', () => {
      it.each([
        ['username', { username: 'renamed' }],
        ['email', { email: 'new@example.com' }],
        ['newPassword', { newPassword: 'a-new-password' }],
      ])('rejects a %s change with 409 DEFAULT_USER_MANAGED, writing nothing', async (_field, changes) => {
        await expectDefaultUserManaged(ctx.service.editUser(7, changes));

        expect(ctx.authService.assertAvailableForUpdate).not.toHaveBeenCalled();
        expect(ctx.userUpdateService.applyUserUpdate).not.toHaveBeenCalled();
        expect(ctx.tokenService.revokeUserTokens).not.toHaveBeenCalled();
      });

      it('rejects even when the values equal the stored ones', async () => {
        await expectDefaultUserManaged(ctx.service.editUser(7, { username: 'Admin', email: 'admin@kerghan.local' }));
      });

      it('still answers 404 for an unknown id', async () => {
        await expect(ctx.service.editUser(404, { username: 'x' })).rejects.toThrow(NotFoundException);
      });

      it('still answers 400 when no field is present', async () => {
        await expect(ctx.service.editUser(7, {})).rejects.toThrow(BadRequestException);
      });

      it('leaves other users editable', async () => {
        await ctx.service.editUser(1, { username: 'renamed' });

        expect(ctx.userUpdateService.applyUserUpdate).toHaveBeenCalled();
      });
    });

    describe('generateRecoveryLink', () => {
      it('rejects with 409 DEFAULT_USER_MANAGED and creates no token', async () => {
        await expectDefaultUserManaged(ctx.service.generateRecoveryLink(7));

        expect(ctx.passwordResetService.issueToken).not.toHaveBeenCalled();
      });

      it('still answers 404 for an unknown id', async () => {
        await expect(ctx.service.generateRecoveryLink(404)).rejects.toThrow(NotFoundException);
      });

      it('still mints a link for other users', async () => {
        await expect(ctx.service.generateRecoveryLink(1)).resolves.toEqual({ resetUrl: 'http://localhost/#/r?token=t' });
      });
    });

    describe('sendRecoveryEmail', () => {
      it('rejects with 409 DEFAULT_USER_MANAGED, creating no token and sending no email', async () => {
        await expectDefaultUserManaged(ctx.service.sendRecoveryEmail(7));

        expect(ctx.passwordResetService.issueToken).not.toHaveBeenCalled();
        expect(ctx.mailService.sendEmailTemplate).not.toHaveBeenCalled();
      });

      it('still answers 404 for an unknown id', async () => {
        await expect(ctx.service.sendRecoveryEmail(404)).rejects.toThrow(NotFoundException);
      });

      it('still sends to other users', async () => {
        await expect(ctx.service.sendRecoveryEmail(1)).resolves.toEqual({ sent: true });
      });
    });
  });

  describe('when the feature is disabled', () => {
    const formerDefault = { id: 7, username: 'admin', email: 'admin@kerghan.local' } as User;

    beforeEach(() => {
      ctx.userRepository.findOneBy.mockResolvedValue(formerDefault);
      ctx.passwordResetService.issueToken.mockResolvedValue({ token: 't', resetUrl: 'http://localhost/#/r?token=t' });
    });

    it('edits a user previously synchronized as default user as usual', async () => {
      await ctx.service.editUser(7, { username: 'renamed' });

      expect(ctx.userUpdateService.applyUserUpdate).toHaveBeenCalledWith(formerDefault, { username: 'renamed' });
    });

    it('mints a recovery link for it as usual', async () => {
      await expect(ctx.service.generateRecoveryLink(7)).resolves.toEqual({ resetUrl: 'http://localhost/#/r?token=t' });
    });
  });
});

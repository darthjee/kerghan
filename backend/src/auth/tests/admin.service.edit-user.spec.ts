import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { User } from '../entities/user.entity.js';
import { AdminServiceHarness, buildAdminServiceHarness } from './support/admin-service-harness.js';

describe('AdminService', () => {
  let ctx: AdminServiceHarness;

  beforeEach(() => {
    ctx = buildAdminServiceHarness();
  });

  describe('editUser', () => {
    const user = { id: 1, username: 'darthjee', email: 'darthjee@example.com' } as User;

    describe('when the user exists', () => {
      beforeEach(() => {
        ctx.userRepository.findOneBy.mockResolvedValue(user);
      });

      it('applies a username change', async () => {
        const result = await ctx.service.editUser(1, { username: 'new-username' });

        expect(result).toBe(user);
        expect(ctx.userUpdateService.applyUserUpdate).toHaveBeenCalledWith(user, {
          username: 'new-username',
        });
      });

      it('applies an email change', async () => {
        await ctx.service.editUser(1, { email: 'new-email@example.com' });

        expect(ctx.userUpdateService.applyUserUpdate).toHaveBeenCalledWith(user, {
          email: 'new-email@example.com',
        });
      });

      it('applies a password change', async () => {
        await ctx.service.editUser(1, { newPassword: 'brand-new-password' });

        expect(ctx.userUpdateService.applyUserUpdate).toHaveBeenCalledWith(user, {
          newPassword: 'brand-new-password',
        });
      });

      it('checks availability excluding the target user itself', async () => {
        await ctx.service.editUser(1, { username: 'new-username', email: 'new-email@example.com' });

        expect(ctx.authService.assertAvailableForUpdate).toHaveBeenCalledWith(
          1,
          'new-username',
          'new-email@example.com',
        );
      });

      it('does not treat the value the user already has as a duplicate (self-exclusion)', async () => {
        await ctx.service.editUser(1, { username: 'darthjee', email: 'darthjee@example.com' });

        expect(ctx.authService.assertAvailableForUpdate).toHaveBeenCalledWith(1, undefined, undefined);
      });

      it('works identically when the target user is the calling admin', async () => {
        const result = await ctx.service.editUser(1, { username: 'new-username' });

        expect(result).toBe(user);
      });

      it('revokes all of the target user\'s refresh tokens on a password change', async () => {
        await ctx.service.editUser(1, { newPassword: 'brand-new-password' });

        expect(ctx.tokenService.revokeUserTokens).toHaveBeenCalledWith(1, 'admin_password_change');
      });

      it('revokes only after the password change is applied', async () => {
        await ctx.service.editUser(1, { newPassword: 'brand-new-password' });

        expect(ctx.userUpdateService.applyUserUpdate.mock.invocationCallOrder[0]).toBeLessThan(
          ctx.tokenService.revokeUserTokens.mock.invocationCallOrder[0],
        );
      });

      it('revokes all tokens, keeping none, when the admin edits their own password', async () => {
        await ctx.service.editUser(1, { username: 'new-username', newPassword: 'brand-new-password' });

        expect(ctx.tokenService.revokeUserTokens).toHaveBeenCalledTimes(1);
        expect(ctx.tokenService.revokeUserTokens).toHaveBeenCalledWith(1, 'admin_password_change');
      });

      it('revokes nothing on a username-only change', async () => {
        await ctx.service.editUser(1, { username: 'new-username' });

        expect(ctx.tokenService.revokeUserTokens).not.toHaveBeenCalled();
      });

      it('revokes nothing on an email-only change', async () => {
        await ctx.service.editUser(1, { email: 'new-email@example.com' });

        expect(ctx.tokenService.revokeUserTokens).not.toHaveBeenCalled();
      });
    });

    describe('when the new username is already taken by another user', () => {
      beforeEach(() => {
        ctx.userRepository.findOneBy.mockResolvedValue(user);
        ctx.authService.assertAvailableForUpdate.mockRejectedValue(
          new ConflictException('Username already in use'),
        );
      });

      it('rejects with ConflictException without applying any changes', async () => {
        await expect(
          ctx.service.editUser(1, { username: 'taken-username' }),
        ).rejects.toThrow(new ConflictException('Username already in use'));

        expect(ctx.userUpdateService.applyUserUpdate).not.toHaveBeenCalled();
      });

      it('revokes nothing, even for a password change', async () => {
        await expect(
          ctx.service.editUser(1, { username: 'taken-username', newPassword: 'brand-new-password' }),
        ).rejects.toThrow(ConflictException);

        expect(ctx.tokenService.revokeUserTokens).not.toHaveBeenCalled();
      });
    });

    describe('when the new email is already taken by another user', () => {
      beforeEach(() => {
        ctx.userRepository.findOneBy.mockResolvedValue(user);
        ctx.authService.assertAvailableForUpdate.mockRejectedValue(
          new ConflictException('Email already in use'),
        );
      });

      it('rejects with ConflictException without applying any changes', async () => {
        await expect(
          ctx.service.editUser(1, { email: 'taken@example.com' }),
        ).rejects.toThrow(new ConflictException('Email already in use'));

        expect(ctx.userUpdateService.applyUserUpdate).not.toHaveBeenCalled();
      });
    });

    describe('when no username, email, or newPassword is provided', () => {
      it('rejects with BadRequestException without loading the user', async () => {
        await expect(ctx.service.editUser(1, {})).rejects.toThrow(BadRequestException);

        expect(ctx.userRepository.findOneBy).not.toHaveBeenCalled();
      });
    });

    describe('when the user does not exist', () => {
      beforeEach(() => {
        ctx.userRepository.findOneBy.mockResolvedValue(null);
      });

      it('rejects with NotFoundException', async () => {
        await expect(ctx.service.editUser(404, { username: 'new-username' })).rejects.toThrow(
          NotFoundException,
        );
      });
    });
  });
});

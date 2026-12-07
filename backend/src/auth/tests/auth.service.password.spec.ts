import { BadRequestException } from '@nestjs/common';
import { IsNull } from 'typeorm';
import { AuthServiceHarness, buildAuthServiceHarness } from './support/auth-service-harness.js';

describe('AuthService', () => {
  let ctx: AuthServiceHarness;

  beforeEach(() => {
    ctx = buildAuthServiceHarness();
  });

  // Detailed recover() behavior (token creation, event shape,
  // enumeration-safety) is covered by `password-reset.service.recover.spec.ts`,
  // where that logic actually lives — this only proves the delegation.
  describe('recover', () => {
    it('delegates to PasswordResetService#recover with the given dto', async () => {
      const dto = { email: 'darthjee@example.com' };

      await ctx.service.recover(dto);

      expect(ctx.passwordResetService.recover).toHaveBeenCalledWith(dto);
    });
  });

  describe('logout', () => {
    it('revokes the matching unrevoked refresh token by its hash, with reason logout', async () => {
      await ctx.service.logout('a-refresh-token');

      expect(ctx.tokenService.hashToken).toHaveBeenCalledWith('a-refresh-token');
      expect(ctx.refreshTokenRepository.update).toHaveBeenCalledWith(
        { tokenHash: 'hashed:a-refresh-token', revokedAt: IsNull() },
        { revokedAt: expect.any(Date), revokedReason: 'logout' },
      );
    });
  });

  // Detailed token-validation/rejection-reason behavior is covered by
  // `password-reset.service.reset-password.spec.ts` — this proves AuthService's own
  // contribution: revoking the user's other sessions on success, and
  // never revoking anything when the token is rejected.
  describe('resetPassword', () => {
    describe('when the token is valid', () => {
      beforeEach(() => {
        ctx.passwordResetService.resetPassword.mockResolvedValue(1);
      });

      it('revokes every other refresh token belonging to that user', async () => {
        await ctx.service.resetPassword({ token: 'a-token', password: 'new-password' });

        expect(ctx.tokenService.revokeUserTokens).toHaveBeenCalledWith(1, 'password_reset');
      });
    });

    describe('when the token is rejected', () => {
      beforeEach(() => {
        ctx.passwordResetService.resetPassword.mockRejectedValue(
          new BadRequestException('Invalid or expired token'),
        );
      });

      it('propagates the BadRequestException', async () => {
        await expect(
          ctx.service.resetPassword({ token: 'bad-token', password: 'new-password' }),
        ).rejects.toThrow(new BadRequestException('Invalid or expired token'));
      });

      it('does not revoke any refresh tokens', async () => {
        await expect(
          ctx.service.resetPassword({ token: 'bad-token', password: 'new-password' }),
        ).rejects.toThrow(BadRequestException);

        expect(ctx.refreshTokenRepository.update).not.toHaveBeenCalled();
        expect(ctx.tokenService.revokeUserTokens).not.toHaveBeenCalled();
      });
    });
  });
});

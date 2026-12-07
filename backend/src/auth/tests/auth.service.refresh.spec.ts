import { UnauthorizedException } from '@nestjs/common';
import { IsNull } from 'typeorm';
import { User } from '../entities/user.entity.js';
import {
  activeSession,
  activeToken,
  AuthServiceHarness,
  buildAuthServiceHarness,
} from './support/auth-service-harness.js';

describe('AuthService', () => {
  let ctx: AuthServiceHarness;

  beforeEach(() => {
    ctx = buildAuthServiceHarness();
  });

  function stubExpiredRefreshToken(): void {
    ctx.refreshTokenRepository.findOneBy.mockResolvedValue({
      ...activeToken,
      expiresAt: new Date(Date.now() - 1000),
    });
  }

  function stubRevokedRefreshToken(revokedReason = 'rotated', expiresAt = activeToken.expiresAt): void {
    ctx.refreshTokenRepository.findOneBy.mockResolvedValue({ ...activeToken, revokedAt: new Date(), revokedReason, expiresAt });
  }

  describe('refresh', () => {
    const user = {
      id: 1,
      username: 'darthjee',
      email: 'darthjee@example.com',
      isAdmin: false,
      status: 'approved',
    } as User;

    describe('when the refresh token is active', () => {
      beforeEach(() => {
        ctx.refreshTokenRepository.findOneBy.mockResolvedValue(activeToken);
        ctx.userRepository.findOneBy.mockResolvedValue(user);
      });

      it('revokes the presented token before issuing a new pair', async () => {
        const result = await ctx.service.refresh('a-refresh-token');

        expect(ctx.refreshTokenRepository.update).toHaveBeenCalledWith(
          { id: 10, revokedAt: IsNull() },
          { revokedAt: expect.any(Date), revokedReason: 'rotated' },
        );
        expect(result.user).toBe(user);
        expect(result.accessToken).toBe('signed-access-token');
        expect(result.refreshToken).not.toBe('a-refresh-token');
      });

      it('delegates session minting to TokenService with the reloaded user, staying regular', async () => {
        await ctx.service.refresh('a-refresh-token');

        expect(ctx.tokenService.issueTokens).toHaveBeenCalledWith(user, false, activeSession);
      });

      it('carries the presented token session identity over to the rotated token', async () => {
        await ctx.service.refresh('a-refresh-token');

        expect(ctx.tokenService.issueTokens.mock.calls[0][2]).toEqual({
          sessionUuid: 'session-uuid-1',
          startedAt: new Date('2026-10-01T00:00:00Z'),
        });
      });
    });

    describe('when the refresh token belongs to a pending user', () => {
      it('rotates as usual', async () => {
        ctx.refreshTokenRepository.findOneBy.mockResolvedValue(activeToken);
        ctx.userRepository.findOneBy.mockResolvedValue({ ...user, status: 'pending' });

        await ctx.service.refresh('a-refresh-token');

        expect(ctx.tokenService.issueTokens).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }), false, activeSession);
        expect(ctx.tokenService.revokeToken).not.toHaveBeenCalled();
      });
    });

    describe('when the refresh token belongs to a denied user', () => {
      beforeEach(() => {
        ctx.refreshTokenRepository.findOneBy.mockResolvedValue(activeToken);
        ctx.userRepository.findOneBy.mockResolvedValue({ ...user, status: 'denied' });
      });

      it('revokes the presented token as admin_denied and rejects with the plain 401', async () => {
        await expect(ctx.service.refresh('a-refresh-token'))
          .rejects.toThrow(new UnauthorizedException('Invalid or expired refresh token'));

        expect(ctx.tokenService.revokeToken).toHaveBeenCalledWith(10, 'admin_denied');
        expect(ctx.tokenService.issueTokens).not.toHaveBeenCalled();
        expect(ctx.refreshTokenRepository.update).not.toHaveBeenCalled();
      });

      it('does not trigger replay detection', async () => {
        await ctx.service.refresh('a-refresh-token').catch(() => undefined);

        expect(ctx.tokenService.revokeUserTokens).not.toHaveBeenCalled();
      });
    });

    describe('when a rotated token of a denied user is replayed', () => {
      it('still triggers replay detection', async () => {
        stubRevokedRefreshToken('rotated');
        ctx.userRepository.findOneBy.mockResolvedValue({ ...user, status: 'denied' });

        await expect(ctx.service.refresh('a-refresh-token')).rejects.toThrow(UnauthorizedException);

        expect(ctx.tokenService.revokeUserTokens).toHaveBeenCalledWith(1, 'replay_detected');
        expect(ctx.tokenService.revokeToken).not.toHaveBeenCalled();
      });
    });

    describe('when the token is revoked concurrently before the rotation write', () => {
      beforeEach(() => {
        ctx.refreshTokenRepository.findOneBy.mockResolvedValue(activeToken);
        ctx.userRepository.findOneBy.mockResolvedValue(user);
        ctx.refreshTokenRepository.update.mockResolvedValue({ affected: 0 });
      });

      it('rejects with UnauthorizedException', async () => {
        await expect(ctx.service.refresh('a-refresh-token')).rejects.toThrow(
          new UnauthorizedException('Invalid or expired refresh token'),
        );
      });

      it('does not issue a new token pair', async () => {
        await expect(ctx.service.refresh('a-refresh-token')).rejects.toThrow(UnauthorizedException);

        expect(ctx.tokenService.issueTokens).not.toHaveBeenCalled();
      });

      it('does not trigger replay detection', async () => {
        await expect(ctx.service.refresh('a-refresh-token')).rejects.toThrow(UnauthorizedException);

        expect(ctx.tokenService.revokeUserTokens).not.toHaveBeenCalled();
      });
    });

    describe('when the presented refresh token belongs to a persistent session', () => {
      beforeEach(() => {
        ctx.refreshTokenRepository.findOneBy.mockResolvedValue({ ...activeToken, keepSignedIn: true });
        ctx.userRepository.findOneBy.mockResolvedValue(user);
      });

      it('carries keepSignedIn: true over to the rotated token', async () => {
        await ctx.service.refresh('a-refresh-token');

        expect(ctx.tokenService.issueTokens).toHaveBeenCalledWith(user, true, activeSession);
      });
    });

    describe('when the refresh token is unknown', () => {
      beforeEach(() => {
        ctx.refreshTokenRepository.findOneBy.mockResolvedValue(null);
      });

      it('rejects with UnauthorizedException', async () => {
        await expect(ctx.service.refresh('unknown-token')).rejects.toThrow(
          new UnauthorizedException('Invalid or expired refresh token'),
        );
      });
    });

    describe('when the refresh token was already rotated', () => {
      beforeEach(() => {
        stubRevokedRefreshToken();
      });

      it('rejects with UnauthorizedException, preventing replay', async () => {
        await expect(ctx.service.refresh('reused-token')).rejects.toThrow(
          new UnauthorizedException('Invalid or expired refresh token'),
        );
      });

      it('treats the replay as a compromise signal, revoking the rest of the token family', async () => {
        await expect(ctx.service.refresh('reused-token')).rejects.toThrow(UnauthorizedException);

        expect(ctx.tokenService.revokeUserTokens).toHaveBeenCalledWith(activeToken.userId, 'replay_detected');
      });
    });

    describe('when the refresh token was rotated and has since expired', () => {
      beforeEach(() => {
        stubRevokedRefreshToken('rotated', new Date(Date.now() - 1000));
      });

      it('rejects with a plain UnauthorizedException, revoking nothing', async () => {
        await expect(ctx.service.refresh('old-token')).rejects.toThrow(
          new UnauthorizedException('Invalid or expired refresh token'),
        );

        expect(ctx.refreshTokenRepository.update).not.toHaveBeenCalled();
        expect(ctx.tokenService.revokeUserTokens).not.toHaveBeenCalled();
      });
    });

    describe.each([
      'logout', 'user_revoked', 'password_change', 'password_reset', 'admin_password_change', 'replay_detected', null,
    ])('when the refresh token was revoked with reason %p', (reason) => {
      beforeEach(() => {
        stubRevokedRefreshToken(reason as unknown as string);
      });

      it('rejects with a plain UnauthorizedException, revoking nothing', async () => {
        await expect(ctx.service.refresh('revoked-token')).rejects.toThrow(
          new UnauthorizedException('Invalid or expired refresh token'),
        );

        expect(ctx.refreshTokenRepository.update).not.toHaveBeenCalled();
        expect(ctx.tokenService.revokeUserTokens).not.toHaveBeenCalled();
      });
    });

    describe('when the refresh token has expired', () => {
      beforeEach(() => {
        stubExpiredRefreshToken();
      });

      it('rejects with UnauthorizedException', async () => {
        await expect(ctx.service.refresh('expired-token')).rejects.toThrow(
          new UnauthorizedException('Invalid or expired refresh token'),
        );
      });

      it('does not treat plain expiry as a compromise signal, leaving the token family untouched', async () => {
        await expect(ctx.service.refresh('expired-token')).rejects.toThrow(UnauthorizedException);

        expect(ctx.refreshTokenRepository.update).not.toHaveBeenCalled();
        expect(ctx.tokenService.revokeUserTokens).not.toHaveBeenCalled();
      });
    });
  });
});

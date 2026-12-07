import { User } from '../entities/user.entity.js';
import { activeToken, AuthServiceHarness, buildAuthServiceHarness } from './support/auth-service-harness.js';

describe('AuthService', () => {
  let ctx: AuthServiceHarness;

  beforeEach(() => {
    ctx = buildAuthServiceHarness();
  });

  describe('status', () => {
    const user = { id: 1, username: 'darthjee', email: 'darthjee@example.com', isAdmin: false, status: 'approved' } as User;
    const defaultUser = { id: 99, username: 'admin', email: 'admin@kerghan.local', isAdmin: true, status: 'approved' } as User;
    const autoSession = {
      user: defaultUser,
      accessToken: 'auto-access-token',
      refreshToken: 'auto-refresh-token',
      refreshTokenExpiresAt: new Date(Date.now() + 60_000),
    };

    const expectNothingRevoked = (): void => {
      expect(ctx.refreshTokenRepository.update).not.toHaveBeenCalled();
      expect(ctx.tokenService.revokeUserTokens).not.toHaveBeenCalled();
    };

    it('looks the active token up through TokenService', async () => {
      await ctx.service.status('a-refresh-token', '127.0.0.1');

      expect(ctx.tokenService.findActiveToken).toHaveBeenCalledWith('a-refresh-token');
    });

    describe('when the refresh token is active', () => {
      beforeEach(() => {
        ctx.tokenService.findActiveToken.mockResolvedValue(activeToken);
        ctx.userRepository.findOneBy.mockResolvedValue(user);
        ctx.defaultUserService.autoLogin.mockResolvedValue(autoSession);
      });

      it('resolves with loggedIn: true and the user isAdmin, with no session', async () => {
        await expect(ctx.service.status('a-refresh-token', '127.0.0.1'))
          .resolves.toEqual({ loggedIn: true, isAdmin: false });
      });

      it('looks the user up by the token row userId', async () => {
        await ctx.service.status('a-refresh-token');

        expect(ctx.userRepository.findOneBy).toHaveBeenCalledWith({ id: 1 });
      });

      it('wins over automatic login, even for another user than the default one', async () => {
        await ctx.service.status('a-refresh-token', '127.0.0.1');

        expect(ctx.defaultUserService.autoLogin).not.toHaveBeenCalled();
      });

      it('does not mutate anything', async () => {
        await ctx.service.status('a-refresh-token');

        expectNothingRevoked();
      });
    });

    describe('when the active token belongs to a pending user', () => {
      beforeEach(() => {
        ctx.tokenService.findActiveToken.mockResolvedValue(activeToken);
        ctx.userRepository.findOneBy.mockResolvedValue({ ...user, status: 'pending' });
        ctx.defaultUserService.autoLogin.mockResolvedValue(autoSession);
      });

      it('resolves with loggedIn: false and status: pending, never logging in automatically', async () => {
        await expect(ctx.service.status('a-refresh-token', '127.0.0.1'))
          .resolves.toEqual({ loggedIn: false, isAdmin: false, status: 'pending' });
        expect(ctx.defaultUserService.autoLogin).not.toHaveBeenCalled();
      });

      it('does not mutate anything', async () => {
        await ctx.service.status('a-refresh-token');

        expectNothingRevoked();
        expect(ctx.tokenService.revokeToken).not.toHaveBeenCalled();
      });
    });

    describe('when the active token belongs to a denied user', () => {
      beforeEach(() => {
        ctx.tokenService.findActiveToken.mockResolvedValue(activeToken);
        ctx.userRepository.findOneBy.mockResolvedValue({ ...user, status: 'denied' });
      });

      it('revokes the presented token as admin_denied', async () => {
        await ctx.service.status('a-refresh-token', '127.0.0.1');

        expect(ctx.tokenService.revokeToken).toHaveBeenCalledWith(10, 'admin_denied');
      });

      it('answers like an anonymous caller when automatic login does not apply', async () => {
        await expect(ctx.service.status('a-refresh-token', '127.0.0.1'))
          .resolves.toEqual({ loggedIn: false, isAdmin: false });
        expect(ctx.defaultUserService.autoLogin).toHaveBeenCalledWith('127.0.0.1');
      });

      it('falls through to automatic login when it applies', async () => {
        ctx.defaultUserService.autoLogin.mockResolvedValue(autoSession);

        await expect(ctx.service.status('a-refresh-token', '127.0.0.1'))
          .resolves.toEqual({ loggedIn: true, isAdmin: true, session: autoSession });
      });
    });

    describe('when the active token belongs to an admin', () => {
      beforeEach(() => {
        ctx.tokenService.findActiveToken.mockResolvedValue(activeToken);
        ctx.userRepository.findOneBy.mockResolvedValue({ ...user, isAdmin: true });
      });

      it('resolves with isAdmin: true', async () => {
        await expect(ctx.service.status('a-refresh-token')).resolves.toEqual({ loggedIn: true, isAdmin: true });
      });
    });

    describe.each([
      ['missing', undefined],
      ['unknown, expired or revoked', 'inactive-token'],
    ])('when the refresh token is %s', (_label, refreshToken) => {
      describe('and automatic login applies', () => {
        beforeEach(() => {
          ctx.defaultUserService.autoLogin.mockResolvedValue(autoSession);
        });

        it('logs in as the default user, returning the session', async () => {
          await expect(ctx.service.status(refreshToken, '127.0.0.1'))
            .resolves.toEqual({ loggedIn: true, isAdmin: true, session: autoSession });
        });

        it('passes the client IP to the automatic login', async () => {
          await ctx.service.status(refreshToken, '10.1.2.3');

          expect(ctx.defaultUserService.autoLogin).toHaveBeenCalledWith('10.1.2.3');
        });

        it('takes isAdmin from the default user', async () => {
          ctx.defaultUserService.autoLogin.mockResolvedValue({ ...autoSession, user: { ...defaultUser, isAdmin: false } });

          await expect(ctx.service.status(refreshToken, '127.0.0.1')).resolves.toMatchObject({ isAdmin: false });
        });

        it('does not revoke anything', async () => {
          await ctx.service.status(refreshToken, '127.0.0.1');

          expectNothingRevoked();
        });
      });

      describe('and automatic login does not apply', () => {
        it('resolves with exactly loggedIn: false and isAdmin: false', async () => {
          await expect(ctx.service.status(refreshToken, '10.0.0.1')).resolves.toEqual({ loggedIn: false, isAdmin: false });
        });

        it('does not look up the user nor revoke anything', async () => {
          await ctx.service.status(refreshToken, '10.0.0.1');

          expect(ctx.userRepository.findOneBy).not.toHaveBeenCalled();
          expectNothingRevoked();
        });
      });
    });

    it('passes an empty client IP when none is given', async () => {
      await ctx.service.status(undefined);

      expect(ctx.defaultUserService.autoLogin).toHaveBeenCalledWith('');
    });
  });
});

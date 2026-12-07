import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { ErrorCodes } from '../../core/error-codes.js';
import { User } from '../entities/user.entity.js';
import { AuthServiceHarness, buildAuthServiceHarness } from './support/auth-service-harness.js';

describe('AuthService', () => {
  let ctx: AuthServiceHarness;

  beforeEach(() => {
    ctx = buildAuthServiceHarness();
  });

  describe('login', () => {
    let user: User;

    beforeEach(async () => {
      user = {
        id: 1,
        username: 'darthjee',
        email: 'darthjee@example.com',
        passwordDigest: await bcrypt.hash('correct-password', 4),
        isAdmin: false,
        status: 'approved',
      } as User;
    });

    describe('when the username exists and the password matches', () => {
      beforeEach(() => {
        ctx.userRepository.findOneBy.mockResolvedValue(user);
      });

      it('resolves with the user and a signed access token', async () => {
        const result = await ctx.service.login({ username: 'darthjee', password: 'correct-password' });

        expect(result.user).toBe(user);
        expect(result.accessToken).toBe('signed-access-token');
      });

      it('looks the user up by username', async () => {
        await ctx.service.login({ username: 'darthjee', password: 'correct-password' });

        expect(ctx.userRepository.findOneBy).toHaveBeenCalledWith({ username: 'darthjee' });
      });

      it('delegates session minting to TokenService as a regular session when keepSignedIn is omitted', async () => {
        await ctx.service.login({ username: 'darthjee', password: 'correct-password' });

        expect(ctx.tokenService.issueTokens).toHaveBeenCalledWith(user, false);
      });

      it('mints a regular session when keepSignedIn is false', async () => {
        await ctx.service.login({ username: 'darthjee', password: 'correct-password', keepSignedIn: false });

        expect(ctx.tokenService.issueTokens).toHaveBeenCalledWith(user, false);
      });

      it('mints a persistent session when keepSignedIn is true', async () => {
        await ctx.service.login({ username: 'darthjee', password: 'correct-password', keepSignedIn: true });

        expect(ctx.tokenService.issueTokens).toHaveBeenCalledWith(user, true);
      });
    });

    describe('when the user is pending and the password matches', () => {
      it('mints a session as usual', async () => {
        ctx.userRepository.findOneBy.mockResolvedValue({ ...user, status: 'pending' });

        const result = await ctx.service.login({ username: 'darthjee', password: 'correct-password' });

        expect(result.accessToken).toBe('signed-access-token');
        expect(ctx.tokenService.issueTokens).toHaveBeenCalled();
      });
    });

    describe('when the user is denied', () => {
      beforeEach(() => {
        ctx.userRepository.findOneBy.mockResolvedValue({ ...user, status: 'denied' });
      });

      it('rejects the right password with 403 USER_DENIED and mints nothing', async () => {
        const error = await ctx.service.login({ username: 'darthjee', password: 'correct-password' }).catch((e: unknown) => e);

        expect(error).toBeInstanceOf(ForbiddenException);
        expect((error as ForbiddenException).getResponse()).toEqual({
          code: ErrorCodes.USER_DENIED,
          message: 'This account has been denied access',
        });
        expect(ctx.tokenService.issueTokens).not.toHaveBeenCalled();
      });

      it('rejects a wrong password with the usual 401', async () => {
        await expect(ctx.service.login({ username: 'darthjee', password: 'wrong-password' }))
          .rejects.toThrow(UnauthorizedException);
        expect(ctx.tokenService.issueTokens).not.toHaveBeenCalled();
      });
    });

    describe('when the password is wrong', () => {
      beforeEach(() => {
        ctx.userRepository.findOneBy.mockResolvedValue(user);
      });

      it('rejects with UnauthorizedException', async () => {
        await expect(
          ctx.service.login({ username: 'darthjee', password: 'wrong-password' }),
        ).rejects.toThrow(new UnauthorizedException('Invalid username or password'));
      });

      it('does not mint a session', async () => {
        await expect(
          ctx.service.login({ username: 'darthjee', password: 'wrong-password' }),
        ).rejects.toThrow(UnauthorizedException);

        expect(ctx.tokenService.issueTokens).not.toHaveBeenCalled();
      });
    });

    describe('when the username is unknown', () => {
      beforeEach(() => {
        ctx.userRepository.findOneBy.mockResolvedValue(null);
      });

      it('rejects with UnauthorizedException', async () => {
        await expect(
          ctx.service.login({ username: 'nobody', password: 'whatever' }),
        ).rejects.toThrow(new UnauthorizedException('Invalid username or password'));
      });
    });
  });
});

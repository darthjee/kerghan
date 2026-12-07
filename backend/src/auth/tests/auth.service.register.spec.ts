import { ConflictException, HttpException } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { ErrorCodes } from '../../core/error-codes.js';
import { UserApprovalConfig } from '../user-approval.config.js';
import { AuthServiceHarness, buildAuthServiceHarness } from './support/auth-service-harness.js';

describe('AuthService', () => {
  let ctx: AuthServiceHarness;

  beforeEach(() => {
    ctx = buildAuthServiceHarness();
  });

  describe('register', () => {
    describe('when the account is created successfully', () => {
      beforeEach(() => {
        ctx.userRepository.findOne.mockResolvedValue(null);
      });

      it('resolves with the created user and a signed access token', async () => {
        const result = await ctx.service.register({
          username: 'darthjee',
          email: 'darthjee@example.com',
          password: 'my-password',
        });

        expect(result.user).toEqual(
          expect.objectContaining({ username: 'darthjee', email: 'darthjee@example.com' }),
        );
        expect(result.accessToken).toBe('signed-access-token');
      });

      it('delegates session minting to TokenService with the created user', async () => {
        await ctx.service.register({
          username: 'darthjee',
          email: 'darthjee@example.com',
          password: 'my-password',
        });

        expect(ctx.tokenService.issueTokens).toHaveBeenCalledWith(
          expect.objectContaining({ username: 'darthjee', isAdmin: false }),
          false,
        );
      });

      it('creates the user with a hashed password digest', async () => {
        await ctx.service.register({
          username: 'darthjee',
          email: 'darthjee@example.com',
          password: 'my-password',
        });

        const { passwordDigest } = ctx.userRepository.create.mock.calls[0][0];

        expect(passwordDigest).not.toBe('my-password');
        await expect(bcrypt.compare('my-password', passwordDigest)).resolves.toBe(true);
      });

      it('creates the user approved when approval is not required', async () => {
        await ctx.service.register({ username: 'darthjee', email: 'darthjee@example.com', password: 'my-password' });

        expect(ctx.userRepository.create.mock.calls[0][0]).toEqual(expect.objectContaining({ status: 'approved' }));
      });

      it('creates the user pending, still minting a session, when approval is required', async () => {
        ctx.userApprovalConfig = new UserApprovalConfig(true);
        ctx.service = ctx.buildService();

        const result = await ctx.service.register({
          username: 'darthjee',
          email: 'darthjee@example.com',
          password: 'my-password',
        });

        expect(ctx.userRepository.create.mock.calls[0][0]).toEqual(expect.objectContaining({ status: 'pending' }));
        expect(result.accessToken).toBe('signed-access-token');
        expect(ctx.tokenService.issueTokens).toHaveBeenCalledWith(expect.objectContaining({ status: 'pending' }), false);
      });

      it('emits a user.registered event with the created user', async () => {
        const result = await ctx.service.register({
          username: 'darthjee',
          email: 'darthjee@example.com',
          password: 'my-password',
        });

        expect(ctx.eventEmitter.emit).toHaveBeenCalledWith(
          'user.registered',
          expect.objectContaining({
            userId: result.user.id,
            username: 'darthjee',
            email: 'darthjee@example.com',
          }),
        );
      });
    });

    describe('when the username is already taken', () => {
      beforeEach(() => {
        ctx.userRepository.findOne.mockResolvedValue({ username: 'darthjee', email: 'other@example.com' });
      });

      it('rejects with a 409 ConflictException carrying USERNAME_TAKEN', async () => {
        const error = await ctx.service
          .register({ username: 'darthjee', email: 'darthjee@example.com', password: 'my-password' })
          .catch((caught: unknown) => caught);

        expect(error).toBeInstanceOf(ConflictException);
        expect((error as HttpException).getResponse()).toEqual({
          code: ErrorCodes.USERNAME_TAKEN,
          message: 'username is not available',
        });
      });
    });

    describe('when the email is already taken', () => {
      beforeEach(() => {
        ctx.userRepository.findOne.mockResolvedValue({ username: 'someone-else', email: 'darthjee@example.com' });
      });

      it('rejects with a 409 ConflictException carrying EMAIL_TAKEN', async () => {
        const error = await ctx.service
          .register({ username: 'darthjee', email: 'darthjee@example.com', password: 'my-password' })
          .catch((caught: unknown) => caught);

        expect(error).toBeInstanceOf(ConflictException);
        expect((error as HttpException).getResponse()).toEqual({
          code: ErrorCodes.EMAIL_TAKEN,
          message: 'email is not available',
        });
      });
    });
  });

  describe('assertAvailableForUpdate', () => {
    describe('when every value is available', () => {
      beforeEach(() => {
        ctx.userRepository.findOne.mockResolvedValue(null);
      });

      it('resolves', async () => {
        await expect(ctx.service.assertAvailableForUpdate(1, 'free', 'free@example.com')).resolves.toBeUndefined();
      });
    });

    describe.each([
      ['username', 'Username already in use', ErrorCodes.USERNAME_TAKEN, ['taken', undefined]],
      ['email', 'Email already in use', ErrorCodes.EMAIL_TAKEN, [undefined, 'taken@example.com']],
    ] as const)('when the %s is taken by another user', (_field, message, code, [username, email]) => {
      beforeEach(() => {
        ctx.userRepository.findOne.mockResolvedValue({ id: 2 });
      });

      it(`rejects with a 409 ConflictException carrying ${code}`, async () => {
        const error = await ctx.service.assertAvailableForUpdate(1, username, email).catch((caught: unknown) => caught);

        expect(error).toBeInstanceOf(ConflictException);
        expect((error as HttpException).getStatus()).toBe(409);
        expect((error as HttpException).getResponse()).toEqual({ code, message });
      });
    });
  });
});

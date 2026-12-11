import request from 'supertest';
import { loginCookie, registerUser, useTestApp } from './auth.controller.e2e-test-support.js';
import { exhaustAccountAttempts, patchAccountRequest } from './support/account-requests.js';
import { expectErrorBody, expectValidationErrorBody } from './support/error-body.js';
import { ErrorCodes } from '../../core/error-codes.js';

describe('AuthController (e2e)', () => {
  const ctx = useTestApp();

  describe('PATCH /auth/account.json', () => {
    const patchAccount = (cookie: string | string[], body: Record<string, unknown>): request.Test =>
      patchAccountRequest(ctx.app, cookie, body);

    it('rejects an unauthenticated request', async () => {
      await request(ctx.app.getHttpServer())
        .patch('/auth/account.json')
        .send({ currentPassword: 'my-password', username: 'new-username' })
        .expect(401);
    });

    describe('with the right current password', () => {
      let response: request.Response;

      beforeEach(async () => {
        const cookie = await loginCookie(ctx.app);

        response = await patchAccount(cookie, {
          currentPassword: 'my-password',
          username: 'new-username',
        }).expect(200);
      });

      it('updates the username and responds with { username, email, githubHandle }', () => {
        expect(response.body).toEqual({ username: 'new-username', email: 'darthjee@example.com', githubHandle: null });
      });

      it('sets the X-Skip-Cache header', () => {
        expect(response.headers['x-skip-cache']).toBe('true');
      });
    });

    it('never changes the caller\'s status', async () => {
      const cookie = await loginCookie(ctx.app);

      await patchAccount(cookie, { currentPassword: 'my-password', username: 'new-username', newPassword: 'brand-new-password' })
        .expect(200);

      expect(ctx.userRepo.rows[0].status).toBe('approved');
    });

    it('rejects the wrong current password without changing the account', async () => {
      const cookie = await loginCookie(ctx.app);

      const response = await patchAccount(cookie, { currentPassword: 'wrong-password', username: 'new-username' });

      expectErrorBody(response, { status: 400, code: ErrorCodes.BAD_REQUEST, message: 'Invalid current password' });
      expect(ctx.userRepo.rows[0].username).toBe('darthjee');
    });

    it('answers a managed field without a current password with 400, changing nothing', async () => {
      const cookie = await loginCookie(ctx.app);

      const response = await patchAccount(cookie, { username: 'new-username', githubHandle: 'darthjee' });

      expectErrorBody(response, { status: 400, code: ErrorCodes.BAD_REQUEST, message: 'currentPassword is required' });
      expect(ctx.userRepo.rows[0]).toMatchObject({ username: 'darthjee' });
      expect(ctx.userRepo.rows[0].githubHandle ?? null).toBeNull();
    });

    it('answers an empty current password with 400 VALIDATION_FAILED', async () => {
      const cookie = await loginCookie(ctx.app);

      const response = await patchAccount(cookie, { username: 'new-username', currentPassword: '' });

      expectValidationErrorBody(response);
      expect(response.body.error.details).toContain('currentPassword should not be empty');
    });

    describe('when the new username/email belongs to another user', () => {
      beforeEach(async () => {
        await registerUser(ctx.app, { username: 'obi-wan', email: 'obi-wan@example.com' });
      });

      it('answers a taken username with 409 USERNAME_TAKEN', async () => {
        const cookie = await loginCookie(ctx.app);

        const response = await patchAccount(cookie, { currentPassword: 'my-password', username: 'obi-wan' });

        expectErrorBody(response, {
          status: 409,
          code: ErrorCodes.USERNAME_TAKEN,
          message: 'Username already in use',
        });
        expect(ctx.userRepo.rows[0].username).toBe('darthjee');
      });

      it('answers a taken email with 409 EMAIL_TAKEN', async () => {
        const cookie = await loginCookie(ctx.app);

        const response = await patchAccount(cookie, { currentPassword: 'my-password', email: 'obi-wan@example.com' });

        expectErrorBody(response, {
          status: 409,
          code: ErrorCodes.EMAIL_TAKEN,
          message: 'Email already in use',
        });
        expect(ctx.userRepo.rows[0].email).toBe('darthjee@example.com');
      });
    });

    it(
      'locks the account out with 423 after 5 failed attempts, even with the right password',
      async () => {
        const cookie = await loginCookie(ctx.app);

        await exhaustAccountAttempts(ctx.app, cookie);

        const response = await patchAccount(cookie, { currentPassword: 'my-password', username: 'new-username' });

        expectErrorBody(response, {
          status: 423,
          code: ErrorCodes.LOCKED,
          message: 'Account temporarily locked due to too many failed attempts',
        });
      },
      15000,
    );
  });
});

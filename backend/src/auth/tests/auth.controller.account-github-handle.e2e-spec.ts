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

    describe('githubHandle', () => {
      const ACCOUNT_MESSAGE = 'At least one of username, email, newPassword or githubHandle is required';

      it('answers a handle-only edit with 200 and { username, email, githubHandle }, without currentPassword', async () => {
        const cookie = await loginCookie(ctx.app);

        const response = await patchAccount(cookie, { githubHandle: '  @DarthJee ' }).expect(200);

        expect(response.body).toEqual({ username: 'darthjee', email: 'darthjee@example.com', githubHandle: 'darthjee' });
        expect(response.headers['x-skip-cache']).toBe('true');
        expect(ctx.userRepo.rows[0].githubHandle).toBe('darthjee');
      });

      it('ignores a wrong currentPassword on a handle-only edit', async () => {
        const cookie = await loginCookie(ctx.app);

        const response = await patchAccount(cookie, { githubHandle: 'darthjee', currentPassword: 'wrong-password' })
          .expect(200);

        expect(response.body.githubHandle).toBe('darthjee');
      });

      it('never counts handle-only edits toward the lockout', async () => {
        const cookie = await loginCookie(ctx.app);

        for (let i = 0; i < 6; i += 1) {
          await patchAccount(cookie, { githubHandle: `handle-${i}`, currentPassword: 'wrong-password' }).expect(200);
        }

        await patchAccount(cookie, { currentPassword: 'my-password', username: 'new-username' }).expect(200);
      }, 15000);

      it('succeeds while the user is locked out', async () => {
        const cookie = await loginCookie(ctx.app);

        await exhaustAccountAttempts(ctx.app, cookie);

        await patchAccount(cookie, { currentPassword: 'my-password', username: 'new-username' }).expect(423);
        await patchAccount(cookie, { githubHandle: 'darthjee' }).expect(200);
      }, 15000);

      it.each([[null], [''], ['  '], ['@']])('clears the handle with %p', async (value) => {
        const cookie = await loginCookie(ctx.app);
        await patchAccount(cookie, { githubHandle: 'darthjee' }).expect(200);

        const response = await patchAccount(cookie, { githubHandle: value }).expect(200);

        expect(response.body.githubHandle).toBeNull();
        expect(ctx.userRepo.rows[0].githubHandle).toBeNull();
      });

      it.each(['a'.repeat(40), '-a', 'a-', 'a--b', 'a_b', 'a.b', 'a/b', 'a b', 'dárth'])(
        'answers the invalid handle %p with 400 VALIDATION_FAILED and stores nothing',
        async (value) => {
          const cookie = await loginCookie(ctx.app);

          const response = await patchAccount(cookie, { githubHandle: value });

          expectValidationErrorBody(response);
          expect(response.body.error.details).toContain('githubHandle must be a valid GitHub username');
          expect(ctx.userRepo.rows[0].githubHandle ?? null).toBeNull();
        },
      );

      it.each([[42], [true], [{ login: 'x' }], [['x']]])('answers the non-string value %p with 400 VALIDATION_FAILED', async (value) => {
        const cookie = await loginCookie(ctx.app);

        expectValidationErrorBody(await patchAccount(cookie, { githubHandle: value }));
      });

      it.each(['username', 'email', 'newPassword'])('answers a null %s with 400 VALIDATION_FAILED', async (field) => {
        const cookie = await loginCookie(ctx.app);

        const response = await patchAccount(cookie, { [field]: null, githubHandle: 'darthjee', currentPassword: 'my-password' });

        expectValidationErrorBody(response);
        expect(ctx.userRepo.rows[0].githubHandle ?? null).toBeNull();
      });

      it.each([[{}], [{ currentPassword: 'my-password' }]])('answers %p with 400 and the account message', async (body) => {
        const cookie = await loginCookie(ctx.app);

        expectErrorBody(await patchAccount(cookie, body), { status: 400, code: ErrorCodes.BAD_REQUEST, message: ACCOUNT_MESSAGE });
      });

      it('stores the handle with a mixed edit', async () => {
        const cookie = await loginCookie(ctx.app);

        const response = await patchAccount(cookie, {
          currentPassword: 'my-password', username: 'new-username', githubHandle: 'darthjee',
        }).expect(200);

        expect(response.body).toEqual({ username: 'new-username', email: 'darthjee@example.com', githubHandle: 'darthjee' });
      });

      it('stores no handle when a mixed edit has a wrong currentPassword', async () => {
        const cookie = await loginCookie(ctx.app);

        await patchAccount(cookie, { currentPassword: 'wrong-password', username: 'x', githubHandle: 'darthjee' })
          .expect(400);

        expect(ctx.userRepo.rows[0].githubHandle ?? null).toBeNull();
      });

      it('saves a handle another user already holds, revealing nothing', async () => {
        await registerUser(ctx.app, { username: 'obi-wan', email: 'obi-wan@example.com' });
        const obiWan = ctx.userRepo.rows.find((row) => row.username === 'obi-wan');
        (obiWan as { githubHandle: string | null }).githubHandle = 'shared';
        const cookie = await loginCookie(ctx.app);

        const response = await patchAccount(cookie, { githubHandle: 'Shared' }).expect(200);

        expect(response.body).toEqual({ username: 'darthjee', email: 'darthjee@example.com', githubHandle: 'shared' });
      });
    });
  });
});

import { createHash } from 'node:crypto';
import request from 'supertest';
import { loginAs, loginCookie, registerUser, useTestApp } from './auth.controller.e2e-test-support.js';
import { patchAccountRequest } from './support/account-requests.js';
import { refreshCookieFor, refreshTokenOf as refreshTokenFrom } from './support/auth-requests.js';

describe('AuthController (e2e)', () => {
  const ctx = useTestApp();

  describe('PATCH /auth/account.json', () => {
    const patchAccount = (cookie: string | string[], body: Record<string, unknown>): request.Test =>
      patchAccountRequest(ctx.app, cookie, body);

    describe('session revocation', () => {
      const refreshTokenOf = async (username = 'darthjee'): Promise<string> =>
        refreshTokenFrom(await loginAs(ctx.app, username));

      // Reads revocation state straight from the fake repository, so the
      // assertions don't depend on `/auth/refresh.json`'s own semantics.
      const isRevoked = (refreshToken: string): boolean => {
        const tokenHash = createHash('sha256').update(refreshToken).digest('hex');
        return ctx.refreshTokenRepo.rows.find((row) => row.tokenHash === tokenHash)?.revokedAt !== null;
      };

      it('keeps the cookie\'s session and revokes the caller\'s others on a password change', async () => {
        const current = await refreshTokenOf();
        const other = await refreshTokenOf();
        const cookie = await loginCookie(ctx.app);

        await patchAccount([cookie, refreshCookieFor(current)], {
          currentPassword: 'my-password',
          newPassword: 'brand-new-password',
        }).expect(200);

        expect(isRevoked(current)).toBe(false);
        expect(isRevoked(other)).toBe(true);
        await request(ctx.app.getHttpServer())
          .post('/auth/refresh.json')
          .set('Cookie', [refreshCookieFor(current)])
          .expect(201);
      }, 15000);

      it('ignores a body-carried refreshToken, revoking every session without the cookie', async () => {
        const current = await refreshTokenOf();
        const cookie = await loginCookie(ctx.app);

        await patchAccount(cookie, {
          currentPassword: 'my-password',
          newPassword: 'brand-new-password',
          refreshToken: current,
        }).expect(200);

        expect(isRevoked(current)).toBe(true);
      }, 15000);

      it('revokes every session of the caller when no refresh-token cookie is sent', async () => {
        const current = await refreshTokenOf();
        const cookie = await loginCookie(ctx.app);

        await patchAccount(cookie, {
          currentPassword: 'my-password',
          newPassword: 'brand-new-password',
        }).expect(200);

        expect(isRevoked(current)).toBe(true);
      });

      it('revokes every session of the caller, and nobody else\'s, when a foreign token cookie is sent', async () => {
        await registerUser(ctx.app, { username: 'obi-wan', email: 'obi-wan@example.com' });
        const current = await refreshTokenOf();
        const foreign = await refreshTokenOf('obi-wan');
        const cookie = await loginCookie(ctx.app);

        await patchAccount([cookie, refreshCookieFor(foreign)], {
          currentPassword: 'my-password',
          newPassword: 'brand-new-password',
        }).expect(200);

        expect(isRevoked(current)).toBe(true);
        expect(isRevoked(foreign)).toBe(false);
      }, 15000);

      it('revokes every session of the caller when an unknown token cookie is sent', async () => {
        const current = await refreshTokenOf();
        const cookie = await loginCookie(ctx.app);

        await patchAccount([cookie, refreshCookieFor('not-a-real-token')], {
          currentPassword: 'my-password',
          newPassword: 'brand-new-password',
        }).expect(200);

        expect(isRevoked(current)).toBe(true);
      });

      it('revokes nothing on a username-only change, even with a refresh-token cookie sent', async () => {
        const current = await refreshTokenOf();
        const other = await refreshTokenOf();
        const cookie = await loginCookie(ctx.app);

        await patchAccount([cookie, refreshCookieFor(current)], {
          currentPassword: 'my-password',
          username: 'new-username',
        }).expect(200);

        expect(isRevoked(current)).toBe(false);
        expect(isRevoked(other)).toBe(false);
      }, 15000);

      it('revokes nothing when the password change fails validation', async () => {
        const other = await refreshTokenOf();
        const cookie = await loginCookie(ctx.app);

        await patchAccount(cookie, {
          currentPassword: 'wrong-password',
          newPassword: 'brand-new-password',
        }).expect(400);

        expect(isRevoked(other)).toBe(false);
      });
    });
  });
});

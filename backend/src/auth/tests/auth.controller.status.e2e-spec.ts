import { loginAs, useTestApp } from './auth.controller.e2e-test-support.js';
import { refreshTokenOf, setCookieHeaders } from './support/auth-requests.js';
import { expectSessionCookiesCleared, logoffRequest, statusRequest } from './support/session-requests.js';

describe('AuthController (e2e)', () => {
  const ctx = useTestApp();

  const logoff = (token?: string) => logoffRequest(ctx.app, token);
  const status = (token?: string) => statusRequest(ctx.app, token);

  describe('status check', () => {
    it('resolves loggedIn: true for an active refresh-token cookie', async () => {
      const token = refreshTokenOf(await loginAs(ctx.app));

      const response = await status(token).expect(201);

      expect(response.body).toEqual({ loggedIn: true, isAdmin: false });
    });

    it('resolves loggedIn: false for an unknown refresh token, without a 401, clearing the cookies', async () => {
      const response = await status('not-a-real-token').expect(201);

      expect(response.body).toEqual({ loggedIn: false, isAdmin: false });
      expectSessionCookiesCleared(response);
    });

    it('resolves loggedIn: false without a cookie, clearing the cookies', async () => {
      const response = await status().expect(201);

      expect(response.body).toEqual({ loggedIn: false, isAdmin: false });
      expectSessionCookiesCleared(response);
    });

    it('ignores a body-carried refresh token', async () => {
      const token = refreshTokenOf(await loginAs(ctx.app));

      const response = await status().send({ refreshToken: token }).expect(201);

      expect(response.body).toEqual({ loggedIn: false, isAdmin: false });
    });

    it('resolves loggedIn: false for a revoked refresh token, without revoking the token family', async () => {
      const token = refreshTokenOf(await loginAs(ctx.app));

      await logoff(token).expect(204);

      const response = await status(token).expect(201);

      expect(response.body).toEqual({ loggedIn: false, isAdmin: false });
    });

    it('resolves isAdmin: true for an active refresh token belonging to an admin', async () => {
      ctx.userRepo.rows[0].isAdmin = true;

      const token = refreshTokenOf(await loginAs(ctx.app));

      const response = await status(token).expect(201);

      expect(response.body).toEqual({ loggedIn: true, isAdmin: true });
    });

    it('does not set or clear any cookie for an active session', async () => {
      const token = refreshTokenOf(await loginAs(ctx.app));

      const response = await status(token).expect(201);

      expect(setCookieHeaders(response)).toEqual([]);
    });

    it('is reachable without an access-token cookie, being @Public()', async () => {
      await status('whatever').expect(201);
    });

    it('sets the X-Skip-Cache header', async () => {
      const response = await status('whatever').expect(201);

      expect(response.headers['x-skip-cache']).toBe('true');
    });
  });
});

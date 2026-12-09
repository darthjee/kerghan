import { loginAs, useTestApp } from './auth.controller.e2e-test-support.js';
import { refreshTokenOf } from './support/auth-requests.js';
import { expectSessionCookiesCleared, logoffRequest, refreshRequest } from './support/session-requests.js';

describe('AuthController (e2e)', () => {
  const ctx = useTestApp();

  const refresh = (token: string) => refreshRequest(ctx.app, token);
  const logoff = (token?: string) => logoffRequest(ctx.app, token);

  describe('logout', () => {
    it('invalidates the cookie refresh token and clears all three session cookies', async () => {
      const token = refreshTokenOf(await loginAs(ctx.app));

      const response = await logoff(token).expect(204);

      expectSessionCookiesCleared(response);

      await refresh(token).expect(401);
    });

    it('answers 204 and clears the session cookies without a cookie', async () => {
      const response = await logoff().expect(204);

      expectSessionCookiesCleared(response);
      expect(ctx.refreshTokenRepo.rows.every((row) => !row.revokedAt)).toBe(true);
    });
  });
});

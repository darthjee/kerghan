import {
  ALWAYS_AUTHENTICATED,
  autoLoginStatus,
  expectLoggedOutResponse,
  useAlwaysAuthenticatedApp,
} from './support/auto-login-e2e.js';
import { ENABLED_DEFAULT_USER, useDefaultUserApp } from './support/default-user-e2e.js';

describe('AuthController automatic login (e2e)', () => {
  describe('with always-authenticated on and the loopback default allowlist', () => {
    const { ctx } = useAlwaysAuthenticatedApp();

    describe('from a disallowed IP', () => {
      it('answers exactly the logged-out response, with the session cookies cleared', async () => {
        const response = await autoLoginStatus(ctx.app, [], '203.0.113.9').expect(201);

        expectLoggedOutResponse(response);
        expect(ctx.refreshTokenRepo.rows).toHaveLength(0);
      });

      it('ignores a forged X-Forwarded-For hop beyond the trusted proxy hops', async () => {
        const response = await autoLoginStatus(ctx.app, [], '127.0.0.1, 203.0.113.9').expect(201);

        expectLoggedOutResponse(response);
        expect(ctx.refreshTokenRepo.rows).toHaveLength(0);
      });

      it('logs in when the trusted hop itself is allowed', async () => {
        const response = await autoLoginStatus(ctx.app, [], '203.0.113.9, 127.0.0.1').expect(201);

        expect(response.body).toEqual({ loggedIn: true, isAdmin: true });
      });
    });
  });

  describe('with a configured allowlist', () => {
    const ctx = useDefaultUserApp({
      defaultUserSettings: { ...ALWAYS_AUTHENTICATED, allowedIps: ['10.0.0.0/8'] },
    });

    it('logs in a client inside the range', async () => {
      const response = await autoLoginStatus(ctx.app, [], '10.1.2.3').expect(201);

      expect(response.body).toEqual({ loggedIn: true, isAdmin: true });
    });

    it('does not log in loopback, which is no longer allowed', async () => {
      const response = await autoLoginStatus(ctx.app).expect(201);

      expectLoggedOutResponse(response);
    });
  });

  describe('with the default user enabled but always-authenticated off', () => {
    const ctx = useDefaultUserApp({ defaultUserSettings: ENABLED_DEFAULT_USER });

    it('answers exactly the logged-out response, with the session cookies cleared', async () => {
      const response = await autoLoginStatus(ctx.app).expect(201);

      expectLoggedOutResponse(response);
      expect(ctx.refreshTokenRepo.rows).toHaveLength(0);
    });
  });

  describe('with the feature off', () => {
    const ctx = useDefaultUserApp({});

    it('answers exactly the logged-out response, with the session cookies cleared', async () => {
      const response = await autoLoginStatus(ctx.app).expect(201);

      expectLoggedOutResponse(response);
      expect(ctx.refreshTokenRepo.rows).toHaveLength(0);
    });
  });
});

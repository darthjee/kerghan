import request from 'supertest';
import {
  findSetCookie,
  loginAs,
  pickCookie,
  refreshCookieFor,
  refreshTokenOf,
} from './support/auth-requests.js';
import {
  ACCESS_TTL_S,
  autoLoginStatus,
  cookieAttributes,
  maxAgeOf,
  REGULAR_TTL_S,
  SESSION_COOKIES,
  useAlwaysAuthenticatedApp,
} from './support/auto-login-e2e.js';
import { DEFAULT_PASSWORD } from './support/default-user-e2e.js';
import { RevokedReason } from '../entities/refresh-token.entity.js';

describe('AuthController automatic login (e2e)', () => {
  describe('with always-authenticated on and the loopback default allowlist', () => {
    const { ctx, defaultUser } = useAlwaysAuthenticatedApp();

    describe('with no cookie from an allowed IP', () => {
      it('answers exactly { loggedIn: true, isAdmin } with isAdmin from the default user', async () => {
        const response = await autoLoginStatus(ctx.app).expect(201);

        expect(response.body).toEqual({ loggedIn: true, isAdmin: true });
      });

      it('takes isAdmin from the default user when it is not an admin', async () => {
        defaultUser().isAdmin = false;

        const response = await autoLoginStatus(ctx.app).expect(201);

        expect(response.body).toEqual({ loggedIn: true, isAdmin: false });
      });

      it('creates a regular session for the default user', async () => {
        await autoLoginStatus(ctx.app).expect(201);

        expect(ctx.refreshTokenRepo.rows).toHaveLength(1);
        const [row] = ctx.refreshTokenRepo.rows;
        expect(row).toMatchObject({ userId: defaultUser().id, keepSignedIn: false, revokedAt: null });
        const ttlMs = row.expiresAt.getTime() - Date.now();
        expect(ttlMs).toBeGreaterThan((REGULAR_TTL_S - 5) * 1000);
        expect(ttlMs).toBeLessThanOrEqual(REGULAR_TTL_S * 1000);
      });

      it('sets the three session cookies with the regular TTLs', async () => {
        const response = await autoLoginStatus(ctx.app).expect(201);

        expect(findSetCookie(response, 'logged_in')).toMatch(/^logged_in=1;/);
        expect(refreshTokenOf(response)).toEqual(expect.any(String));
        expect(maxAgeOf(response, 'access_token')).toBe(ACCESS_TTL_S);

        for (const name of ['refresh_token', 'logged_in']) {
          expect(maxAgeOf(response, name)).toBeGreaterThanOrEqual(REGULAR_TTL_S - 5);
          expect(maxAgeOf(response, name)).toBeLessThanOrEqual(REGULAR_TTL_S);
        }
      });

      it('sets cookies with the same names and attributes as login.json', async () => {
        const auto = await autoLoginStatus(ctx.app).expect(201);
        const login = await loginAs(ctx.app, 'admin', DEFAULT_PASSWORD).expect(201);

        for (const name of SESSION_COOKIES) {
          expect(cookieAttributes(auto, name)).toBe(cookieAttributes(login, name));
        }
        expect(cookieAttributes(auto, 'access_token')).toMatch(/HttpOnly; Secure; SameSite=Strict/);
        expect(cookieAttributes(auto, 'refresh_token')).toMatch(/Path=\/auth; .*HttpOnly; Secure; SameSite=Strict/);
        expect(cookieAttributes(auto, 'logged_in')).not.toMatch(/HttpOnly/);
      });

      it('marks the response never-cacheable', async () => {
        const response = await autoLoginStatus(ctx.app).expect(201);

        expect(response.headers['x-skip-cache']).toBe('true');
      });

      it('creates a session usable for protected endpoints and listed as current', async () => {
        const response = await autoLoginStatus(ctx.app).expect(201);
        const cookies = [pickCookie(response, 'access_token'), pickCookie(response, 'refresh_token')];

        const listed = await request(ctx.app.getHttpServer())
          .post('/auth/sessions/mine.json')
          .set('Cookie', cookies)
          .expect(201);

        expect(listed.body.sessions).toEqual([
          expect.objectContaining({ keepSignedIn: false, current: true }),
        ]);
      });

      it('gives every cookie-less client its own session', async () => {
        await autoLoginStatus(ctx.app).expect(201);
        await autoLoginStatus(ctx.app).expect(201);

        expect(ctx.refreshTokenRepo.rows).toHaveLength(2);
      });
    });

    it('still answers 401 on a protected endpoint without a cookie, issuing no session', async () => {
      await request(ctx.app.getHttpServer()).get('/protected').expect(401);

      expect(ctx.refreshTokenRepo.rows).toHaveLength(0);
    });

    it('logs in again after logout', async () => {
      const first = await autoLoginStatus(ctx.app).expect(201);
      const token = refreshTokenOf(first);

      await request(ctx.app.getHttpServer())
        .delete('/auth/logoff.json')
        .set('Cookie', [refreshCookieFor(token)])
        .expect(204);

      const second = await autoLoginStatus(ctx.app, [refreshCookieFor(token)]).expect(201);

      expect(second.body).toEqual({ loggedIn: true, isAdmin: true });
      expect(refreshTokenOf(second)).not.toBe(token);
      expect(ctx.refreshTokenRepo.rows[0].revokedReason).toBe(RevokedReason.LOGOUT);
    });
  });
});

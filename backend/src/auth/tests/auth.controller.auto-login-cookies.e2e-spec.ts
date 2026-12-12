import request from 'supertest';
import {
  findSetCookie,
  loginAs,
  refreshCookieFor,
  refreshTokenOf,
  setCookieHeaders,
} from './support/auth-requests.js';
import { autoLoginStatus, useAlwaysAuthenticatedApp } from './support/auto-login-e2e.js';
import { RevokedReason } from '../entities/refresh-token.entity.js';

describe('AuthController automatic login (e2e)', () => {
  describe('with always-authenticated on and the loopback default allowlist', () => {
    const { ctx, defaultUser, darthjee } = useAlwaysAuthenticatedApp();

    describe('with an unknown refresh cookie', () => {
      it('logs in automatically', async () => {
        const response = await autoLoginStatus(ctx.app, [refreshCookieFor('not-a-real-token')]).expect(201);

        expect(response.body).toEqual({ loggedIn: true, isAdmin: true });
        expect(findSetCookie(response, 'logged_in')).toMatch(/^logged_in=1;/);
      });
    });

    describe.each([
      ['expired', (row: { expiresAt: Date }): void => {
        row.expiresAt = new Date(Date.now() - 1000);
      }],
      ['revoked', (row: { revokedAt: Date | null; revokedReason: RevokedReason | null }): void => {
        row.revokedAt = new Date();
        row.revokedReason = RevokedReason.USER_REVOKED;
      }],
    ])('with an %s refresh cookie of another user', (_label, invalidate) => {
      it('logs in automatically as the default user, revoking nothing else', async () => {
        const token = refreshTokenOf(await loginAs(ctx.app).expect(201));
        const [row] = ctx.refreshTokenRepo.rows;
        invalidate(row as never);
        const before = ctx.refreshTokenRepo.rows.map((entry) => ({ ...entry }));

        const response = await autoLoginStatus(ctx.app, [refreshCookieFor(token)]).expect(201);

        expect(response.body).toEqual({ loggedIn: true, isAdmin: true });
        expect(ctx.refreshTokenRepo.rows.slice(0, before.length)).toEqual(before);
        expect(ctx.refreshTokenRepo.rows.at(-1)).toMatchObject({ userId: defaultUser().id });
      });
    });

    describe('with a valid refresh cookie of a denied user', () => {
      it('revokes it admin_denied and logs in automatically as the default user', async () => {
        const token = refreshTokenOf(await loginAs(ctx.app).expect(201));
        const [row] = ctx.refreshTokenRepo.rows;
        darthjee().status = 'denied';

        const response = await autoLoginStatus(ctx.app, [refreshCookieFor(token)]).expect(201);

        expect(response.body).toEqual({ loggedIn: true, isAdmin: true });
        expect(findSetCookie(response, 'logged_in')).toMatch(/^logged_in=1;/);
        expect(row.revokedReason).toBe(RevokedReason.ADMIN_DENIED);
        expect(ctx.refreshTokenRepo.rows.at(-1)).toMatchObject({ userId: defaultUser().id });
      });
    });

    describe('with a valid refresh cookie of a pending user', () => {
      it('answers status: pending, keeping the session and never logging in automatically', async () => {
        const token = refreshTokenOf(await loginAs(ctx.app).expect(201));
        darthjee().status = 'pending';

        const response = await autoLoginStatus(ctx.app, [refreshCookieFor(token)]).expect(201);

        expect(response.body).toEqual({ loggedIn: false, isAdmin: false, status: 'pending' });
        expect(setCookieHeaders(response)).toEqual([]);
        expect(ctx.refreshTokenRepo.rows).toHaveLength(1);
      });
    });

    describe('with a valid refresh cookie', () => {
      it('keeps an explicit login as another user, issuing no session', async () => {
        const token = refreshTokenOf(await loginAs(ctx.app).expect(201));

        const response = await autoLoginStatus(ctx.app, [refreshCookieFor(token)]).expect(201);

        expect(response.body).toEqual({ loggedIn: true, isAdmin: false });
        expect(setCookieHeaders(response)).toEqual([]);
        expect(ctx.refreshTokenRepo.rows).toHaveLength(1);
        expect(ctx.refreshTokenRepo.rows[0]).toMatchObject({ userId: darthjee().id, revokedAt: null });
      });

      it('follows the existing flow with an expired access token, not automatic login', async () => {
        const login = await loginAs(ctx.app).expect(201);
        const cookies = ['access_token=expired.or.garbage', refreshCookieFor(refreshTokenOf(login))];

        const response = await autoLoginStatus(ctx.app, cookies).expect(201);

        expect(response.body).toEqual({ loggedIn: true, isAdmin: false });
        expect(ctx.refreshTokenRepo.rows).toHaveLength(1);

        await request(ctx.app.getHttpServer())
          .post('/auth/refresh.json')
          .set('Cookie', [refreshCookieFor(refreshTokenOf(login))])
          .expect(201)
          .expect(({ body }) => expect(body.user).toMatchObject({ username: 'darthjee' }));
      });
    });
  });
});

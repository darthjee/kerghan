import request from 'supertest';
import { loginAs, useTestApp } from './auth.controller.e2e-test-support.js';
import { findSetCookie, refreshTokenOf, registerUser } from './support/auth-requests.js';
import { expectSessionCookiesCleared, logoffRequest, refreshRequest } from './support/session-requests.js';

describe('AuthController (e2e)', () => {
  const ctx = useTestApp();

  const refresh = (token: string) => refreshRequest(ctx.app, token);
  const logoff = (token?: string) => logoffRequest(ctx.app, token);

  describe('refresh token rotation', () => {
    it('issues a new token pair from the cookie and invalidates the old refresh token', async () => {
      const oldRefreshToken = refreshTokenOf(await loginAs(ctx.app));

      const refreshed = await refresh(oldRefreshToken).expect(201);

      expect(refreshed.body).toEqual({ user: expect.objectContaining({ username: 'darthjee' }) });
      expect(refreshed.body.refreshToken).toBeUndefined();
      expect(refreshTokenOf(refreshed)).not.toBe(oldRefreshToken);
      expect(findSetCookie(refreshed, 'logged_in')).toMatch(/^logged_in=1;/);

      await refresh(oldRefreshToken).expect(401);
    });

    it('keeps the session identity (session_uuid, started_at) on the rotated row', async () => {
      const login = await loginAs(ctx.app);
      const original = ctx.refreshTokenRepo.rows[ctx.refreshTokenRepo.rows.length - 1];

      await refresh(refreshTokenOf(login)).expect(201);

      const rotated = ctx.refreshTokenRepo.rows[ctx.refreshTokenRepo.rows.length - 1];

      expect(rotated).not.toBe(original);
      expect(rotated.sessionUuid).toBe(original.sessionUuid);
      expect(rotated.startedAt).toEqual(original.startedAt);
    });

    it('treats a replayed rotated token as theft, revoking every token of the user', async () => {
      const token = refreshTokenOf(await loginAs(ctx.app));
      const refreshed = await refresh(token).expect(201);

      await refresh(token).expect(401);

      await refresh(refreshTokenOf(refreshed)).expect(401);
      expect(ctx.refreshTokenRepo.rows.map((row) => row.revokedReason)).toContain('replay_detected');
    });

    it('answers a plain 401 for an expired rotated token, revoking nothing else', async () => {
      const token = refreshTokenOf(await loginAs(ctx.app));
      const presented = ctx.refreshTokenRepo.rows[ctx.refreshTokenRepo.rows.length - 1];
      const refreshed = await refresh(token).expect(201);

      presented.expiresAt = new Date(Date.now() - 1000);

      await refresh(token).expect(401);
      await refresh(refreshTokenOf(refreshed)).expect(201);
    });

    it('answers a plain 401 for a logged-out token, revoking nothing else', async () => {
      const kept = refreshTokenOf(await loginAs(ctx.app));
      const loggedOut = refreshTokenOf(await loginAs(ctx.app));

      await logoff(loggedOut).expect(204);

      await refresh(loggedOut).expect(401);
      await refresh(kept).expect(201);
    });

    it('lets only one of two concurrent refreshes of the same token succeed', async () => {
      const token = refreshTokenOf(await loginAs(ctx.app));

      const responses = await Promise.all([refresh(token), refresh(token)]);

      expect(responses.map((response) => response.status).sort()).toEqual([201, 401]);
    });

    it('rejects an expired refresh token, clearing the session cookies', async () => {
      const token = refreshTokenOf(await loginAs(ctx.app));

      // `rows[0]` is the token issued by `register()` in the outer
      // `beforeEach` — the one under test here is the last one created, by
      // this test's own `login` call.
      ctx.refreshTokenRepo.rows[ctx.refreshTokenRepo.rows.length - 1].expiresAt = new Date(Date.now() - 1000);

      const response = await refresh(token).expect(401);

      expectSessionCookiesCleared(response);
    });

    it('answers 401 and clears the session cookies when neither cookie nor body token is sent', async () => {
      const rowsBefore = ctx.refreshTokenRepo.rows.length;

      const response = await request(ctx.app.getHttpServer()).post('/auth/refresh.json').expect(401);

      expectSessionCookiesCleared(response);
      expect(ctx.refreshTokenRepo.rows).toHaveLength(rowsBefore);
    });
  });

  describe('expired refresh-token pruning on mint', () => {
    const expire = (row: { expiresAt: Date }): void => {
      row.expiresAt = new Date(Date.now() - 1000);
    };

    it('deletes the user\'s expired rows on login', async () => {
      const registered = ctx.refreshTokenRepo.rows[0];
      expire(registered);

      await loginAs(ctx.app).expect(201);

      expect(ctx.refreshTokenRepo.rows).not.toContain(registered);
    });

    it('deletes the user\'s expired rows on refresh', async () => {
      const token = refreshTokenOf(await loginAs(ctx.app));
      const registered = ctx.refreshTokenRepo.rows[0];
      expire(registered);

      await refresh(token).expect(201);

      expect(ctx.refreshTokenRepo.rows).not.toContain(registered);
    });

    it('keeps the user\'s revoked but unexpired rows', async () => {
      const token = refreshTokenOf(await loginAs(ctx.app));
      const loggedOut = ctx.refreshTokenRepo.rows[ctx.refreshTokenRepo.rows.length - 1];

      await logoff(token).expect(204);
      await loginAs(ctx.app).expect(201);

      expect(loggedOut.revokedAt).not.toBeNull();
      expect(ctx.refreshTokenRepo.rows).toContain(loggedOut);
    });

    it('leaves other users\' expired rows untouched', async () => {
      await registerUser(ctx.app, { username: 'leia', email: 'leia@example.com' }).expect(201);
      const othersRow = ctx.refreshTokenRepo.rows[ctx.refreshTokenRepo.rows.length - 1];
      expire(othersRow);

      await loginAs(ctx.app).expect(201);

      expect(ctx.refreshTokenRepo.rows).toContain(othersRow);
    });

    it('still detects a rotated token replayed before it expires', async () => {
      const token = refreshTokenOf(await loginAs(ctx.app));
      expire(ctx.refreshTokenRepo.rows[0]);

      await refresh(token).expect(201);
      await refresh(token).expect(401);

      expect(ctx.refreshTokenRepo.rows.map((row) => row.revokedReason)).toContain('replay_detected');
    });
  });

  describe('migration fallback (TODO(#324-migration))', () => {
    it('rotates a body-carried token when the cookie is absent, moving it into the cookie', async () => {
      const token = refreshTokenOf(await loginAs(ctx.app));

      const response = await request(ctx.app.getHttpServer())
        .post('/auth/refresh.json')
        .send({ refreshToken: token })
        .expect(201);

      expect(response.body.refreshToken).toBeUndefined();
      expect(refreshTokenOf(response)).not.toBe(token);
    });

    it('rejects an over-long body-carried token with 400, without touching the token store', async () => {
      const rowsBefore = ctx.refreshTokenRepo.rows.length;

      await request(ctx.app.getHttpServer())
        .post('/auth/refresh.json')
        .send({ refreshToken: 'a'.repeat(129) })
        .expect(400);

      expect(ctx.refreshTokenRepo.rows).toHaveLength(rowsBefore);
    });

    it('lets the cookie win over a body token when both are present', async () => {
      const cookieToken = refreshTokenOf(await loginAs(ctx.app));
      const bodyToken = refreshTokenOf(await loginAs(ctx.app));

      await refresh(cookieToken).send({ refreshToken: bodyToken }).expect(201);

      // Only the cookie's token was rotated: the body token is still active.
      await refresh(bodyToken).expect(201);
    }, 15000);
  });
});

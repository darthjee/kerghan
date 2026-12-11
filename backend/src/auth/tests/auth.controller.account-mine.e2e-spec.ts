import request from 'supertest';
import { loginCookie, registerUser, useTestApp } from './auth.controller.e2e-test-support.js';

describe('AuthController (e2e)', () => {
  const ctx = useTestApp();

  describe('POST /auth/account/mine.json', () => {
    function postMine(cookie: string): request.Test {
      return request(ctx.app.getHttpServer()).post('/auth/account/mine.json').set('Cookie', [cookie]);
    }

    it('rejects an unauthenticated request', async () => {
      await request(ctx.app.getHttpServer()).post('/auth/account/mine.json').expect(401);
    });

    it('answers 201 with the session user\'s own { username, email, githubHandle }', async () => {
      await registerUser(ctx.app, { username: 'obi-wan', email: 'obi-wan@example.com' });
      ctx.userRepo.rows[0].githubHandle = 'darthjee';

      const response = await postMine(await loginCookie(ctx.app)).expect(201);

      expect(response.body).toEqual({ username: 'darthjee', email: 'darthjee@example.com', githubHandle: 'darthjee' });
    });

    it('answers a null githubHandle when unset', async () => {
      const response = await postMine(await loginCookie(ctx.app)).expect(201);

      expect(response.body.githubHandle).toBeNull();
    });

    it('sets the X-Skip-Cache header', async () => {
      const response = await postMine(await loginCookie(ctx.app)).expect(201);

      expect(response.headers['x-skip-cache']).toBe('true');
    });

    it('answers 401 when the session user no longer exists', async () => {
      const cookie = await loginCookie(ctx.app);
      ctx.userRepo.rows.splice(0, ctx.userRepo.rows.length);

      await postMine(cookie).expect(401);
    });
  });
});

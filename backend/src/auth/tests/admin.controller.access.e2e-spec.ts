import request from 'supertest';
import { registerUser, useTestApp } from './auth.controller.e2e-test-support.js';
import { registerAndLogin } from './support/admin-e2e.js';
import { expectErrorBody } from './support/error-body.js';
import { ErrorCodes } from '../../core/error-codes.js';

describe('AdminController access (e2e)', () => {
  const ctx = useTestApp({ adminGuard: true, registerDefaultUser: false });

  describe('when the caller is unauthenticated', () => {
    it('rejects users/search.json with 401', async () => {
      await request(ctx.app.getHttpServer()).post('/admin/users/search.json').send({}).expect(401);
    });

    it('rejects recovery-link.json with 401', async () => {
      await request(ctx.app.getHttpServer()).post('/admin/users/1/recovery-link.json').expect(401);
    });

    it('rejects send-recovery-email.json with 401', async () => {
      await request(ctx.app.getHttpServer()).post('/admin/users/1/send-recovery-email.json').expect(401);
    });

    it('rejects edit.json with 401', async () => {
      await request(ctx.app.getHttpServer())
        .post('/admin/users/1/edit.json')
        .send({ username: 'new-username' })
        .expect(401);
    });

    it.each(['approve.json', 'deny.json'])('rejects %s with 401', async (action) => {
      await request(ctx.app.getHttpServer()).post(`/admin/users/1/${action}`).send({}).expect(401);
    });
  });

  describe('when the caller is authenticated but not an admin', () => {
    let cookie: string;

    beforeEach(async () => {
      cookie = await registerAndLogin(ctx.app, 'darthjee', 'darthjee@example.com');
    });

    it('rejects users/search.json with 403 FORBIDDEN', async () => {
      const response = await request(ctx.app.getHttpServer())
        .post('/admin/users/search.json')
        .set('Cookie', [cookie])
        .send({});

      expectErrorBody(response, { status: 403, code: ErrorCodes.FORBIDDEN, message: 'Admin access required' });
    });

    it('rejects recovery-link.json with 403', async () => {
      await request(ctx.app.getHttpServer())
        .post('/admin/users/1/recovery-link.json')
        .set('Cookie', [cookie])
        .expect(403);
    });

    it('rejects send-recovery-email.json with 403', async () => {
      await request(ctx.app.getHttpServer())
        .post('/admin/users/1/send-recovery-email.json')
        .set('Cookie', [cookie])
        .expect(403);
    });

    it('rejects edit.json with 403', async () => {
      await request(ctx.app.getHttpServer())
        .post('/admin/users/1/edit.json')
        .set('Cookie', [cookie])
        .send({ username: 'new-username' })
        .expect(403);
    });

    it.each(['approve.json', 'deny.json'])('rejects %s with 403 FORBIDDEN, changing nothing', async (action) => {
      await registerUser(ctx.app, { username: 'luke', email: 'luke@example.com' });
      const target = ctx.userRepo.rows.find((row) => row.username === 'luke')!;
      target.status = 'pending';

      const response = await request(ctx.app.getHttpServer())
        .post(`/admin/users/${target.id}/${action}`)
        .set('Cookie', [cookie])
        .send({});

      expectErrorBody(response, { status: 403, code: ErrorCodes.FORBIDDEN, message: 'Admin access required' });
      expect(target.status).toBe('pending');
    });
  });
});

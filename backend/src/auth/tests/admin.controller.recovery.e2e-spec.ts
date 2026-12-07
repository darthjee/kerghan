import request from 'supertest';
import { useTestApp } from './auth.controller.e2e-test-support.js';
import { useAdminCaller } from './support/admin-e2e.js';

describe('AdminController recovery (e2e)', () => {
  const ctx = useTestApp({ adminGuard: true, registerDefaultUser: false });

  describe('when the caller is an admin', () => {
    const caller = useAdminCaller(ctx);

    describe('POST /admin/users/:id/recovery-link.json', () => {
      describe('for an existing user', () => {
        let response: request.Response;

        beforeEach(async () => {
          response = await request(ctx.app.getHttpServer())
            .post(`/admin/users/${caller.targetUserId}/recovery-link.json`)
            .set('Cookie', [caller.adminCookie])
            .expect(201);
        });

        it('mints a fresh recovery link', () => {
          expect(response.body).toEqual({
            resetUrl: expect.stringMatching(/\/#\/recover-password\?token=.+$/),
          });
        });

        it('sets the X-Skip-Cache header', () => {
          expect(response.headers['x-skip-cache']).toBe('true');
        });
      });

      it('responds 404 for an unknown user id', async () => {
        await request(ctx.app.getHttpServer())
          .post('/admin/users/999999/recovery-link.json')
          .set('Cookie', [caller.adminCookie])
          .expect(404);
      });
    });

    describe('POST /admin/users/:id/send-recovery-email.json', () => {
      describe('for an existing user', () => {
        let response: request.Response;

        beforeEach(async () => {
          response = await request(ctx.app.getHttpServer())
            .post(`/admin/users/${caller.targetUserId}/send-recovery-email.json`)
            .set('Cookie', [caller.adminCookie])
            .expect(201);
        });

        it('responds with a sent boolean', () => {
          expect(response.body).toEqual({ sent: expect.any(Boolean) });
        });

        it('sets the X-Skip-Cache header', () => {
          expect(response.headers['x-skip-cache']).toBe('true');
        });
      });

      it('responds 404 for an unknown user id', async () => {
        await request(ctx.app.getHttpServer())
          .post('/admin/users/999999/send-recovery-email.json')
          .set('Cookie', [caller.adminCookie])
          .expect(404);
      });
    });
  });
});

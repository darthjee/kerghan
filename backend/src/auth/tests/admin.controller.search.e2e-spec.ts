import request from 'supertest';
import { useTestApp } from './auth.controller.e2e-test-support.js';
import { useAdminCaller } from './support/admin-e2e.js';
import { ErrorCodes } from '../../core/error-codes.js';

describe('AdminController search (e2e)', () => {
  const ctx = useTestApp({ adminGuard: true, registerDefaultUser: false });

  describe('when the caller is an admin', () => {
    const caller = useAdminCaller(ctx);

    describe('POST /admin/users/search.json', () => {
      describe('when q is omitted', () => {
        let response: request.Response;

        beforeEach(async () => {
          response = await request(ctx.app.getHttpServer())
            .post('/admin/users/search.json')
            .set('Cookie', [caller.adminCookie])
            .send({})
            .expect(201);
        });

        it('returns every user', () => {
          expect(response.body.users).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                id: caller.targetUserId,
                username: 'darthjee',
                email: 'darthjee@example.com',
                isAdmin: false,
                createdAt: expect.any(String),
              }),
            ]),
          );
        });

        it('sets the X-Skip-Cache header', () => {
          expect(response.headers['x-skip-cache']).toBe('true');
        });
      });

      it('filters by q against username/email', async () => {
        const response = await request(ctx.app.getHttpServer())
          .post('/admin/users/search.json')
          .set('Cookie', [caller.adminCookie])
          .send({ q: 'darth' })
          .expect(201);

        expect(response.body.users).toHaveLength(1);
        expect(response.body.users[0]).toEqual(expect.objectContaining({ username: 'darthjee' }));
      });

      describe('with a status filter', () => {
        beforeEach(() => {
          caller.target().status = 'pending';
        });

        it('returns only users in that status', async () => {
          const response = await request(ctx.app.getHttpServer())
            .post('/admin/users/search.json')
            .set('Cookie', [caller.adminCookie])
            .send({ status: 'pending' })
            .expect(201);

          expect(response.body.users).toEqual([
            expect.objectContaining({ id: caller.targetUserId, status: 'pending' }),
          ]);
        });

        it('combines the status filter with q (AND)', async () => {
          const matching = await request(ctx.app.getHttpServer())
            .post('/admin/users/search.json')
            .set('Cookie', [caller.adminCookie])
            .send({ q: 'darth', status: 'pending' })
            .expect(201);
          const notMatching = await request(ctx.app.getHttpServer())
            .post('/admin/users/search.json')
            .set('Cookie', [caller.adminCookie])
            .send({ q: 'obi', status: 'pending' })
            .expect(201);

          expect(matching.body.users).toEqual([expect.objectContaining({ username: 'darthjee' })]);
          expect(notMatching.body.users).toEqual([]);
        });
      });

      it('rejects an unknown status with 400 VALIDATION_FAILED', async () => {
        const response = await request(ctx.app.getHttpServer())
          .post('/admin/users/search.json')
          .set('Cookie', [caller.adminCookie])
          .send({ status: 'banned' });

        expect(response.status).toBe(400);
        expect(response.body.error.code).toBe(ErrorCodes.VALIDATION_FAILED);
      });

      describe('the response shape', () => {
        let response: request.Response;

        beforeEach(async () => {
          response = await request(ctx.app.getHttpServer())
            .post('/admin/users/search.json')
            .set('Cookie', [caller.adminCookie])
            .send({})
            .expect(201);
        });

        it('carries each user\'s status and no secret fields', () => {
          response.body.users.forEach((user: Record<string, unknown>) => {
            expect(Object.keys(user).sort()).toEqual(
              ['createdAt', 'email', 'id', 'isAdmin', 'status', 'username'],
            );
          });
        });

        it('returns the calling admin\'s id as currentUserId', () => {
          const adminRow = caller.admin();

          expect(response.body.currentUserId).toBe(adminRow.id);
        });
      });
    });
  });
});

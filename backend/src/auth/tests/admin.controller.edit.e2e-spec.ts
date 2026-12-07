import request from 'supertest';
import { useTestApp } from './auth.controller.e2e-test-support.js';
import { useAdminCaller } from './support/admin-e2e.js';
import { expectErrorBody } from './support/error-body.js';
import { ErrorCodes } from '../../core/error-codes.js';
import { User } from '../entities/user.entity.js';

describe('AdminController edit (e2e)', () => {
  const ctx = useTestApp({ adminGuard: true, registerDefaultUser: false });

  describe('when the caller is an admin', () => {
    const caller = useAdminCaller(ctx);

    describe('POST /admin/users/:id/edit.json', () => {
      describe('for an existing user', () => {
        let response: request.Response;

        beforeEach(async () => {
          response = await request(ctx.app.getHttpServer())
            .post(`/admin/users/${caller.targetUserId}/edit.json`)
            .set('Cookie', [caller.adminCookie])
            .send({
              username: 'darthjee-renamed',
              email: 'darthjee-renamed@example.com',
              newPassword: 'brand-new-password',
            })
            .expect(201);
        });

        it('updates the username, email, and password', () => {
          expect(response.body).toEqual({
            user: expect.objectContaining({
              id: caller.targetUserId,
              username: 'darthjee-renamed',
              email: 'darthjee-renamed@example.com',
              isAdmin: false,
              createdAt: expect.any(String),
              status: 'approved',
            }),
          });
        });

        it('sets the X-Skip-Cache header', () => {
          expect(response.headers['x-skip-cache']).toBe('true');
        });
      });

      it('never changes the user\'s status', async () => {
        const target = caller.target();
        target.status = 'denied';

        await request(ctx.app.getHttpServer())
          .post(`/admin/users/${caller.targetUserId}/edit.json`)
          .set('Cookie', [caller.adminCookie])
          .send({ username: 'darthjee-renamed', newPassword: 'brand-new-password' })
          .expect(201);

        expect(target.status).toBe('denied');
      });

      it('responds 404 for an unknown user id', async () => {
        await request(ctx.app.getHttpServer())
          .post('/admin/users/999999/edit.json')
          .set('Cookie', [caller.adminCookie])
          .send({ username: 'new-username' })
          .expect(404);
      });

      it('responds 400 without applying changes when no field is given', async () => {
        await request(ctx.app.getHttpServer())
          .post(`/admin/users/${caller.targetUserId}/edit.json`)
          .set('Cookie', [caller.adminCookie])
          .send({})
          .expect(400);
      });

      describe('githubHandle', () => {
        const target = (): User => caller.target();

        it('strips githubHandle from a mixed body and never writes it', async () => {
          const response = await caller.post(`/admin/users/${caller.targetUserId}/edit.json`, {
            username: 'darthjee-renamed',
            githubHandle: 'darthjee',
          }).expect(201);

          expect(response.body.user).not.toHaveProperty('githubHandle');
          expect(target()).toMatchObject({ username: 'darthjee-renamed' });
          expect(target().githubHandle ?? null).toBeNull();
        });

        it('answers a body holding only githubHandle with 400 and the unchanged admin message', async () => {
          const response = await caller.post(`/admin/users/${caller.targetUserId}/edit.json`, { githubHandle: 'darthjee' });

          expectErrorBody(response, {
            status: 400,
            code: ErrorCodes.BAD_REQUEST,
            message: 'At least one of username, email, or newPassword is required',
          });
          expect(target().githubHandle ?? null).toBeNull();
        });

        it('never exposes a stored handle in edit or search responses', async () => {
          target().githubHandle = 'darthjee';

          const edit = await caller.post(`/admin/users/${caller.targetUserId}/edit.json`, { username: 'darthjee-renamed' })
            .expect(201);
          const search = await caller.post('/admin/users/search.json', {}).expect(201);

          expect(edit.body.user).not.toHaveProperty('githubHandle');
          for (const item of search.body.users) {
            expect(item).not.toHaveProperty('githubHandle');
          }
          expect(target().githubHandle).toBe('darthjee');
        });
      });

      it('responds 400 (not a raw 500) when newPassword is shorter than 8 characters', async () => {
        await request(ctx.app.getHttpServer())
          .post(`/admin/users/${caller.targetUserId}/edit.json`)
          .set('Cookie', [caller.adminCookie])
          .send({ newPassword: 'short' })
          .expect(400);
      });
    });
  });
});

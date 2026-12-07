import request from 'supertest';
import { loginCookie, useTestApp } from './auth.controller.e2e-test-support.js';
import { useAdminCaller } from './support/admin-e2e.js';
import { ErrorCodes } from '../../core/error-codes.js';
import { User } from '../entities/user.entity.js';

describe('AdminController approve/deny (e2e)', () => {
  const ctx = useTestApp({ adminGuard: true, registerDefaultUser: false });

  describe('when the caller is an admin', () => {
    const caller = useAdminCaller(ctx);

    describe('POST /admin/users/:id/approve.json', () => {
      let target: User;

      beforeEach(() => {
        target = caller.target();
      });

      describe('for a pending user', () => {
        let targetCookie: string;
        let response: request.Response;

        beforeEach(async () => {
          targetCookie = await loginCookie(ctx.app, 'darthjee');
          target.status = 'pending';

          response = await caller.post(`/admin/users/${caller.targetUserId}/approve.json`).expect(200);
        });

        it('approves the user and returns the user item', () => {
          expect(response.body).toEqual({
            user: {
              id: caller.targetUserId,
              username: 'darthjee',
              email: 'darthjee@example.com',
              isAdmin: false,
              createdAt: expect.any(String),
              status: 'approved',
            },
          });
          expect(target.status).toBe('approved');
        });

        it('sets the X-Skip-Cache header', () => {
          expect(response.headers['x-skip-cache']).toBe('true');
        });

        it('lets the user\'s existing session through the gate on its next request', async () => {
          await request(ctx.app.getHttpServer()).get('/protected').set('Cookie', [targetCookie]).expect(200);
        });
      });

      it.each(['approved', 'denied'] as const)(
        'answers 422 USER_NOT_PENDING for a %s user, changing nothing',
        async (status) => {
          target.status = status;

          const response = await caller.post(`/admin/users/${caller.targetUserId}/approve.json`);

          expect(response.status).toBe(422);
          expect(response.body.error.code).toBe(ErrorCodes.USER_NOT_PENDING);
          expect(target.status).toBe(status);
        },
      );

      it('responds 404 for an unknown user id', async () => {
        await caller.post('/admin/users/999999/approve.json').expect(404);
      });
    });

    describe('POST /admin/users/:id/deny.json', () => {
      let target: User;

      beforeEach(() => {
        target = caller.target();
      });

      it.each(['pending', 'approved', 'denied'] as const)(
        'denies a %s user and returns the user item',
        async (status) => {
          target.status = status;

          const response = await caller.post(`/admin/users/${caller.targetUserId}/deny.json`).expect(200);

          expect(response.body).toEqual({
            user: expect.objectContaining({ id: caller.targetUserId, username: 'darthjee', status: 'denied' }),
          });
          expect(response.headers['x-skip-cache']).toBe('true');
          expect(target.status).toBe('denied');
        },
      );

      describe('for a signed-in user', () => {
        let targetCookie: string;

        beforeEach(async () => {
          targetCookie = await loginCookie(ctx.app, 'darthjee');
        });

        it('revokes every active refresh token with admin_denied, keeping earlier reasons', async () => {
          const targetTokens = ctx.refreshTokenRepo.rows.filter((row) => row.userId === caller.targetUserId);
          const [alreadyRevoked] = targetTokens;
          const revokedAt = new Date(Date.now() - 60_000);
          alreadyRevoked.revokedAt = revokedAt;
          alreadyRevoked.revokedReason = 'logout';

          await caller.post(`/admin/users/${caller.targetUserId}/deny.json`).expect(200);

          expect(targetTokens.length).toBeGreaterThan(1);
          expect(alreadyRevoked).toEqual(expect.objectContaining({ revokedAt, revokedReason: 'logout' }));
          targetTokens.slice(1).forEach((row) => {
            expect(row).toEqual(expect.objectContaining({ revokedAt: expect.any(Date), revokedReason: 'admin_denied' }));
          });
        });

        it('leaves other users\' refresh tokens untouched', async () => {
          await caller.post(`/admin/users/${caller.targetUserId}/deny.json`).expect(200);

          ctx.refreshTokenRepo.rows
            .filter((row) => row.userId !== caller.targetUserId)
            .forEach((row) => expect(row.revokedAt).toBeFalsy());
        });

        it('answers 401 on the denied user\'s next request', async () => {
          await caller.post(`/admin/users/${caller.targetUserId}/deny.json`).expect(200);

          await request(ctx.app.getHttpServer()).get('/protected').set('Cookie', [targetCookie]).expect(401);
        });
      });

      it('answers 422 CANNOT_DENY_SELF for the caller\'s own account, changing nothing', async () => {
        const adminRow = caller.admin();

        const response = await caller.post(`/admin/users/${adminRow.id}/deny.json`);

        expect(response.status).toBe(422);
        expect(response.body.error.code).toBe(ErrorCodes.CANNOT_DENY_SELF);
        expect(adminRow.status).toBe('approved');
        expect(ctx.refreshTokenRepo.rows.filter((row) => row.userId === adminRow.id && row.revokedAt)).toEqual([]);
      });

      it('responds 404 for an unknown user id', async () => {
        await caller.post('/admin/users/999999/deny.json').expect(404);
      });
    });

    describe('other admin routes on a denied user', () => {
      let target: User;

      beforeEach(() => {
        target = caller.target();
        target.status = 'denied';
      });

      it.each([
        ['edit.json', { username: 'darthjee-renamed' }],
        ['recovery-link.json', {}],
        ['send-recovery-email.json', {}],
      ])('%s behaves as for any user and leaves the status denied', async (action, body) => {
        await caller.post(`/admin/users/${caller.targetUserId}/${action}`, body).expect(201);

        expect(target.status).toBe('denied');
      });
    });
  });
});

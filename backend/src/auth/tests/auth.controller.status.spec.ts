import type { Response } from 'express';
import { authResult, requestWith, useAuthControllerHarness } from './support/auth-controller-harness.js';

describe('AuthController', () => {
  const harness = useAuthControllerHarness();

  describe('POST /auth/status.json', () => {
    describe('when the service reports an active session', () => {
      it('responds with { loggedIn: true, isAdmin } without touching the cookies', async () => {
        harness.authService.status.mockResolvedValue({ loggedIn: true, isAdmin: false });
        const controller = harness.buildController();

        const result = await controller.status(
          requestWith({ refresh_token: 'a-refresh-token' }),
          harness.res as unknown as Response,
        );

        expect(harness.authService.status).toHaveBeenCalledWith('a-refresh-token', '127.0.0.1');
        expect(result).toEqual({ loggedIn: true, isAdmin: false });
        expect(harness.res.cookie).not.toHaveBeenCalled();
        expect(harness.res.clearCookie).not.toHaveBeenCalled();
      });
    });

    describe('when the service reports no active session', () => {
      it('responds with { loggedIn: false, isAdmin: false } and clears the session cookies', async () => {
        harness.authService.status.mockResolvedValue({ loggedIn: false, isAdmin: false });
        const controller = harness.buildController();

        const result = await controller.status(
          requestWith({ refresh_token: 'unknown' }),
          harness.res as unknown as Response,
        );

        expect(result).toEqual({ loggedIn: false, isAdmin: false });
        expect(harness.res.clearCookie).toHaveBeenCalledTimes(3);
      });
    });

    describe('when the service reports a pending user', () => {
      it('responds with { loggedIn: false, isAdmin: false, status: "pending" }, keeping the cookies', async () => {
        harness.authService.status.mockResolvedValue({ loggedIn: false, isAdmin: false, status: 'pending' });

        const result = await harness.buildController().status(
          requestWith({ refresh_token: 'a-refresh-token' }),
          harness.res as unknown as Response,
        );

        expect(result).toEqual({ loggedIn: false, isAdmin: false, status: 'pending' });
        expect(harness.res.cookie).not.toHaveBeenCalled();
        expect(harness.res.clearCookie).not.toHaveBeenCalled();
      });
    });

    describe('when the cookie is absent', () => {
      it('asks the service with an undefined token', async () => {
        harness.authService.status.mockResolvedValue({ loggedIn: false, isAdmin: false });
        const controller = harness.buildController();

        await controller.status(requestWith(), harness.res as unknown as Response);

        expect(harness.authService.status).toHaveBeenCalledWith(undefined, '127.0.0.1');
      });
    });

    describe('when the service logs the caller in automatically', () => {
      beforeEach(() => {
        harness.authService.status.mockResolvedValue({
          loggedIn: true,
          isAdmin: true,
          session: authResult(harness.user),
        });
      });

      it('responds with exactly { loggedIn, isAdmin }, never leaking the session', async () => {
        const result = await harness.buildController().status(requestWith(), harness.res as unknown as Response);

        expect(result).toEqual({ loggedIn: true, isAdmin: true });
      });

      it('sets the three session cookies and clears none', async () => {
        await harness.buildController().status(requestWith(), harness.res as unknown as Response);

        expect(harness.res.cookie.mock.calls.map(([name]) => name))
          .toEqual(['access_token', 'refresh_token', 'logged_in']);
        expect(harness.res.clearCookie).not.toHaveBeenCalled();
      });
    });
  });
});

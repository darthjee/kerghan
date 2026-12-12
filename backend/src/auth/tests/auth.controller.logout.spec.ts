import type { Response } from 'express';
import { requestWith, useAuthControllerHarness } from './support/auth-controller-harness.js';

describe('AuthController', () => {
  const harness = useAuthControllerHarness();

  describe('DELETE /auth/logoff.json', () => {
    it('revokes the cookie refresh token and clears the session cookies', async () => {
      const controller = harness.buildController();

      await controller.logout(requestWith({ refresh_token: 'a-refresh-token' }), harness.res as unknown as Response);

      expect(harness.authService.logout).toHaveBeenCalledWith('a-refresh-token');
      expect(harness.res.clearCookie).toHaveBeenCalledWith('access_token', expect.objectContaining({ path: '/' }));
      expect(harness.res.clearCookie).toHaveBeenCalledWith('refresh_token', expect.objectContaining({ path: '/auth' }));
      expect(harness.res.clearCookie).toHaveBeenCalledWith('logged_in', expect.objectContaining({ path: '/' }));
    });

    it('clears the session cookies without revoking anything when the cookie is absent', async () => {
      const controller = harness.buildController();

      await controller.logout(requestWith(), harness.res as unknown as Response);

      expect(harness.authService.logout).not.toHaveBeenCalled();
      expect(harness.res.clearCookie).toHaveBeenCalledTimes(3);
    });
  });
});

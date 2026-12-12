import { UnauthorizedException } from '@nestjs/common';
import type { Response } from 'express';
import { authResult, requestWith, useAuthControllerHarness } from './support/auth-controller-harness.js';

describe('AuthController', () => {
  const harness = useAuthControllerHarness();

  describe('POST /auth/refresh.json', () => {
    beforeEach(() => {
      harness.authService.refresh.mockResolvedValue(authResult(harness.user));
    });

    it('rotates the cookie token', async () => {
      const controller = harness.buildController();

      await controller.refresh(requestWith({ refresh_token: 'cookie-token' }), {}, harness.res as unknown as Response);

      expect(harness.authService.refresh).toHaveBeenCalledWith('cookie-token');
      expect(harness.res.cookie).toHaveBeenCalledWith('refresh_token', 'a-refresh-token', expect.anything());
    });

    it('prefers the cookie over the body fallback token', async () => {
      const controller = harness.buildController();

      await controller.refresh(
        requestWith({ refresh_token: 'cookie-token' }),
        { refreshToken: 'body-token' },
        harness.res as unknown as Response,
      );

      expect(harness.authService.refresh).toHaveBeenCalledWith('cookie-token');
    });

    it('falls back to the body token when the cookie is absent', async () => {
      const controller = harness.buildController();

      await controller.refresh(requestWith(), { refreshToken: 'body-token' }, harness.res as unknown as Response);

      expect(harness.authService.refresh).toHaveBeenCalledWith('body-token');
    });

    it('answers 401 without calling the service, clearing the cookies, when no token is present', async () => {
      const controller = harness.buildController();

      await expect(controller.refresh(requestWith(), {}, harness.res as unknown as Response))
        .rejects.toBeInstanceOf(UnauthorizedException);

      expect(harness.authService.refresh).not.toHaveBeenCalled();
      expect(harness.res.clearCookie).toHaveBeenCalledWith('refresh_token', expect.objectContaining({ path: '/auth' }));
    });

    it('clears the cookies and rethrows when the service rejects the token', async () => {
      harness.authService.refresh.mockRejectedValue(new UnauthorizedException());
      const controller = harness.buildController();

      await expect(controller.refresh(requestWith({ refresh_token: 'bad' }), {}, harness.res as unknown as Response))
        .rejects.toBeInstanceOf(UnauthorizedException);

      expect(harness.res.clearCookie).toHaveBeenCalledWith('access_token', expect.objectContaining({ path: '/' }));
      expect(harness.res.clearCookie).toHaveBeenCalledWith('refresh_token', expect.objectContaining({ path: '/auth' }));
      expect(harness.res.clearCookie).toHaveBeenCalledWith('logged_in', expect.objectContaining({ path: '/' }));
    });

    it('does not clear the cookies on a non-401 failure', async () => {
      harness.authService.refresh.mockRejectedValue(new Error('boom'));
      const controller = harness.buildController();

      await expect(controller.refresh(requestWith({ refresh_token: 'x' }), {}, harness.res as unknown as Response))
        .rejects.toThrow('boom');

      expect(harness.res.clearCookie).not.toHaveBeenCalled();
    });
  });
});

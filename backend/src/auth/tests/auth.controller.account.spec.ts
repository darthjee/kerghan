import { requestWith, useAuthControllerHarness } from './support/auth-controller-harness.js';

describe('AuthController', () => {
  const harness = useAuthControllerHarness();

  describe('PATCH /auth/account.json', () => {
    it('delegates to AccountService with the session user id and the cookie token, and returns its result', async () => {
      const accountService = {
        updateAccount: jest.fn().mockResolvedValue({ username: 'new-username', email: 'darthjee@example.com' }),
      };
      const controller = harness.buildController({ accountService });
      const dto = { currentPassword: 'my-password', username: 'new-username' };
      const currentUser = { sub: 1, sid: '1b4e28ba-2fa1-4d2e-8f3a-9c1d2e3f4a5b', username: 'darthjee', isAdmin: false };

      const result = await controller.updateAccount(dto, currentUser, requestWith({ refresh_token: 'cookie-token' }));

      expect(accountService.updateAccount).toHaveBeenCalledWith(1, dto, 'cookie-token');
      expect(result).toEqual({ username: 'new-username', email: 'darthjee@example.com' });
    });

    it('passes undefined when the cookie is absent', async () => {
      const accountService = { updateAccount: jest.fn().mockResolvedValue({}) };
      const controller = harness.buildController({ accountService });
      const dto = { currentPassword: 'my-password', newPassword: 'new-password' };

      await controller.updateAccount(dto, { sub: 1, sid: '1b4e28ba-2fa1-4d2e-8f3a-9c1d2e3f4a5b', username: 'darthjee', isAdmin: false }, requestWith());

      expect(accountService.updateAccount).toHaveBeenCalledWith(1, dto, undefined);
    });
  });
});

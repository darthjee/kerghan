import bcrypt from 'bcryptjs';
import { useAccountServiceHarness } from './support/account-service-harness.js';

describe('AccountService', () => {
  const harness = useAccountServiceHarness();

  describe('updateAccount', () => {
    describe('when only the username is provided', () => {
      it('updates the username and returns the resulting { username, email, githubHandle }', async () => {
        const result = await harness.service.updateAccount(1, {
          currentPassword: 'current-password',
          username: 'new-username',
        });

        expect(result).toEqual({ username: 'new-username', email: 'darthjee@example.com', githubHandle: null });
      });

      it('resets the abuse-guard lockout counter on success', async () => {
        await harness.service.updateAccount(1, {
          currentPassword: 'current-password',
          username: 'new-username',
        });

        expect(harness.abuseGuard.reset).toHaveBeenCalledWith(1);
      });

      it('revokes no sessions, even when a current refresh token is presented', async () => {
        await harness.service.updateAccount(1, {
          currentPassword: 'current-password',
          username: 'new-username',
        }, 'current-refresh-token');

        expect(harness.tokenService.revokeUserTokens).not.toHaveBeenCalled();
      });
    });

    describe('when only the email is provided', () => {
      it('updates the email and returns the resulting { username, email, githubHandle }', async () => {
        const result = await harness.service.updateAccount(1, {
          currentPassword: 'current-password',
          email: 'new-email@example.com',
        });

        expect(result).toEqual({ username: 'darthjee', email: 'new-email@example.com', githubHandle: null });
      });

      it('revokes no sessions, even when a current refresh token is presented', async () => {
        await harness.service.updateAccount(1, {
          currentPassword: 'current-password',
          email: 'new-email@example.com',
        }, 'current-refresh-token');

        expect(harness.tokenService.revokeUserTokens).not.toHaveBeenCalled();
      });
    });

    describe('when only the newPassword is provided', () => {
      it('hashes and stores the new password digest', async () => {
        const originalDigest = harness.user.passwordDigest;

        await harness.service.updateAccount(1, {
          currentPassword: 'current-password',
          newPassword: 'brand-new-password',
        });

        const savedUser = harness.userRepository.save.mock.calls[0][0];

        expect(savedUser.passwordDigest).not.toBe(originalDigest);
        await expect(bcrypt.compare('brand-new-password', savedUser.passwordDigest)).resolves.toBe(true);
      });

      it('returns the unchanged { username, email, githubHandle }', async () => {
        const result = await harness.service.updateAccount(1, {
          currentPassword: 'current-password',
          newPassword: 'brand-new-password',
        });

        expect(result).toEqual({ username: 'darthjee', email: 'darthjee@example.com', githubHandle: null });
      });

      it('revokes the caller\'s other sessions, keeping the presented refresh token', async () => {
        await harness.service.updateAccount(1, {
          currentPassword: 'current-password',
          newPassword: 'brand-new-password',
        }, 'current-refresh-token');

        expect(harness.tokenService.revokeUserTokens)
          .toHaveBeenCalledWith(1, 'password_change', 'current-refresh-token');
      });

      it('revokes all of the caller\'s sessions when no current refresh token is presented', async () => {
        await harness.service.updateAccount(1, {
          currentPassword: 'current-password',
          newPassword: 'brand-new-password',
        });

        expect(harness.tokenService.revokeUserTokens).toHaveBeenCalledWith(1, 'password_change', undefined);
      });

      it('revokes only after the new password is saved', async () => {
        await harness.service.updateAccount(1, {
          currentPassword: 'current-password',
          newPassword: 'brand-new-password',
        });

        expect(harness.userRepository.save.mock.invocationCallOrder[0]).toBeLessThan(
          harness.tokenService.revokeUserTokens.mock.invocationCallOrder[0],
        );
      });
    });

    describe('when username, email, and newPassword are all provided', () => {
      it('applies all three updates', async () => {
        const result = await harness.service.updateAccount(1, {
          currentPassword: 'current-password',
          username: 'new-username',
          email: 'new-email@example.com',
          newPassword: 'brand-new-password',
        });

        expect(result).toEqual({ username: 'new-username', email: 'new-email@example.com', githubHandle: null });

        const savedUser = harness.userRepository.save.mock.calls[0][0];
        await expect(bcrypt.compare('brand-new-password', savedUser.passwordDigest)).resolves.toBe(true);
      });
    });

    describe('when the username/email are set to the value the user already has', () => {
      it('does not treat it as a duplicate (self-exclusion)', async () => {
        await harness.service.updateAccount(1, {
          currentPassword: 'current-password',
          username: 'darthjee',
          email: 'darthjee@example.com',
        });

        expect(harness.authService.assertAvailableForUpdate).toHaveBeenCalledWith(1, undefined, undefined);
        expect(harness.userRepository.save).toHaveBeenCalled();
      });
    });
  });
});

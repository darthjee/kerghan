import { BadRequestException } from '@nestjs/common';
import { User } from '../entities/user.entity.js';
import { useAccountServiceHarness } from './support/account-service-harness.js';
import { defaultUserServiceDouble, expectDefaultUserManaged } from './support/default-user-service-double.js';

describe('AccountService', () => {
  const harness = useAccountServiceHarness();

  describe('updateAccount', () => {
    describe('when the caller is the default user (feature enabled)', () => {
      beforeEach(() => {
        harness.rebuildService(defaultUserServiceDouble(1));
      });

      it.each([
        ['username', { username: 'new-username' }],
        ['email', { email: 'new@example.com' }],
        ['newPassword', { newPassword: 'a-new-password' }],
      ])('rejects a %s change with 409 DEFAULT_USER_MANAGED and saves nothing', async (_field, changes) => {
        await expectDefaultUserManaged(
          harness.service.updateAccount(1, { currentPassword: 'current-password', ...changes }),
        );

        expect(harness.userRepository.save).not.toHaveBeenCalled();
        expect(harness.tokenService.revokeUserTokens).not.toHaveBeenCalled();
      });

      it('rejects even when the values equal the stored ones', async () => {
        await expectDefaultUserManaged(harness.service.updateAccount(1, {
          currentPassword: 'current-password',
          username: 'darthjee',
          email: 'darthjee@example.com',
          newPassword: 'current-password',
        }));

        expect(harness.userRepository.save).not.toHaveBeenCalled();
      });

      it('never checks currentPassword: a wrong one still gets 409', async () => {
        await expectDefaultUserManaged(harness.service.updateAccount(1, { currentPassword: 'wrong', username: 'x' }));

        expect(harness.userRepository.findOneBy).not.toHaveBeenCalled();
      });

      it('never calls registerFailure nor resets the lockout', async () => {
        await expectDefaultUserManaged(harness.service.updateAccount(1, { currentPassword: 'wrong', username: 'x' }));

        expect(harness.abuseGuard.registerFailure).not.toHaveBeenCalled();
        expect(harness.abuseGuard.reset).not.toHaveBeenCalled();
      });

      it('answers 409, not 423, when the default user is locked out', async () => {
        harness.abuseGuard.isLockedOut.mockResolvedValue(true);

        await expectDefaultUserManaged(
          harness.service.updateAccount(1, { currentPassword: 'current-password', username: 'x' }),
        );

        expect(harness.abuseGuard.isLockedOut).not.toHaveBeenCalled();
      });

      it('still rejects a request with no field with 400, before the block', async () => {
        await expect(harness.service.updateAccount(1, { currentPassword: 'current-password' }))
          .rejects.toThrow(BadRequestException);
      });

      it('leaves other users editable', async () => {
        const other = { ...harness.user, id: 2 } as User;
        harness.userRepository.findOneBy.mockResolvedValue(other);

        await expect(harness.service.updateAccount(2, { currentPassword: 'current-password', username: 'renamed' }))
          .resolves.toEqual({ username: 'renamed', email: 'darthjee@example.com', githubHandle: null });
      });
    });

    describe('when the feature is disabled', () => {
      it('lets a user previously synchronized as default user edit as usual', async () => {
        await expect(harness.service.updateAccount(1, { currentPassword: 'current-password', username: 'renamed' }))
          .resolves.toEqual({ username: 'renamed', email: 'darthjee@example.com', githubHandle: null });
      });
    });
  });
});

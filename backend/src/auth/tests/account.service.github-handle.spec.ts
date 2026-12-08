import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import { useAccountServiceHarness } from './support/account-service-harness.js';
import { defaultUserServiceDouble, expectDefaultUserManaged } from './support/default-user-service-double.js';

const ACCOUNT_MESSAGE = 'At least one of username, email, newPassword or githubHandle is required';

describe('AccountService (GitHub handle)', () => {
  const harness = useAccountServiceHarness();

  function expectGuardUntouched(): void {
    expect(harness.abuseGuard.isLockedOut).not.toHaveBeenCalled();
    expect(harness.abuseGuard.registerFailure).not.toHaveBeenCalled();
    expect(harness.abuseGuard.reset).not.toHaveBeenCalled();
  }

  describe('updateAccount, handle-only edit', () => {
    it('stores the handle without a currentPassword and returns the summary', async () => {
      await expect(harness.service.updateAccount(1, { githubHandle: 'darthjee' }))
        .resolves.toEqual({ username: 'darthjee', email: 'darthjee@example.com', githubHandle: 'darthjee' });

      expect(harness.userRepository.save).toHaveBeenCalledWith(expect.objectContaining({ githubHandle: 'darthjee' }));
    });

    it('ignores a wrong currentPassword: same answer, nothing counted', async () => {
      await expect(harness.service.updateAccount(1, { githubHandle: 'darthjee', currentPassword: 'wrong' }))
        .resolves.toEqual({ username: 'darthjee', email: 'darthjee@example.com', githubHandle: 'darthjee' });

      expectGuardUntouched();
    });

    it('never touches the abuse guard (no lockout check, no failure, no reset)', async () => {
      await harness.service.updateAccount(1, { githubHandle: 'darthjee' });

      expectGuardUntouched();
    });

    it('succeeds while the user is locked out', async () => {
      harness.abuseGuard.isLockedOut.mockResolvedValue(true);

      await expect(harness.service.updateAccount(1, { githubHandle: 'darthjee' }))
        .resolves.toMatchObject({ githubHandle: 'darthjee' });
    });

    it('clears the handle with null', async () => {
      harness.user.githubHandle = 'darthjee';

      await expect(harness.service.updateAccount(1, { githubHandle: null }))
        .resolves.toMatchObject({ githubHandle: null });
      expect(harness.userRepository.save).toHaveBeenCalledWith(expect.objectContaining({ githubHandle: null }));
    });

    it('never revokes sessions nor checks availability', async () => {
      await harness.service.updateAccount(1, { githubHandle: 'darthjee' }, 'current-refresh-token');

      expect(harness.tokenService.revokeUserTokens).not.toHaveBeenCalled();
      expect(harness.authService.assertAvailableForUpdate).not.toHaveBeenCalled();
    });

    it('answers 401 when the session user no longer exists', async () => {
      harness.userRepository.findOneBy.mockResolvedValue(null);

      await expect(harness.service.updateAccount(1, { githubHandle: 'darthjee' })).rejects.toThrow(UnauthorizedException);
      expect(harness.userRepository.save).not.toHaveBeenCalled();
    });

    // The DTO normalises before the service sees the value, so a case-only
    // (`DarthJee`) or `@`-only (`@darthjee`) edit reaches it as `darthjee`.
    it('skips the write when the normalised handle equals the stored one', async () => {
      harness.user.githubHandle = 'darthjee';

      await expect(harness.service.updateAccount(1, { githubHandle: 'darthjee' }))
        .resolves.toEqual({ username: 'darthjee', email: 'darthjee@example.com', githubHandle: 'darthjee' });
      expect(harness.userRepository.save).not.toHaveBeenCalled();
    });

    it('skips the write when clearing an already empty handle', async () => {
      await expect(harness.service.updateAccount(1, { githubHandle: null })).resolves.toMatchObject({ githubHandle: null });
      expect(harness.userRepository.save).not.toHaveBeenCalled();
    });

    it('rejects a body with only currentPassword with the account message', async () => {
      await expect(harness.service.updateAccount(1, { currentPassword: 'current-password' }))
        .rejects.toThrow(new BadRequestException(ACCOUNT_MESSAGE));
      expect(harness.userRepository.findOneBy).not.toHaveBeenCalled();
    });

    it('rejects an empty body with the account message', async () => {
      await expect(harness.service.updateAccount(1, {})).rejects.toThrow(new BadRequestException(ACCOUNT_MESSAGE));
    });
  });

  describe('updateAccount, mixed edit', () => {
    it('stores the handle in the same save as the managed fields', async () => {
      await expect(harness.service.updateAccount(1, {
        currentPassword: 'current-password', username: 'renamed', githubHandle: 'darthjee',
      })).resolves.toEqual({ username: 'renamed', email: 'darthjee@example.com', githubHandle: 'darthjee' });

      expect(harness.userRepository.save).toHaveBeenCalledTimes(1);
      expect(harness.abuseGuard.reset).toHaveBeenCalledWith(1);
    });

    it('answers 400 without currentPassword, counts a failure and stores no handle', async () => {
      await expect(harness.service.updateAccount(1, { username: 'renamed', githubHandle: 'darthjee' }))
        .rejects.toThrow(new BadRequestException('currentPassword is required'));

      expect(harness.abuseGuard.registerFailure).toHaveBeenCalledWith(1);
      expect(harness.userRepository.save).not.toHaveBeenCalled();
      expect(harness.user.githubHandle).toBeNull();
    });

    it('answers 400 with a wrong currentPassword, counts a failure and stores no handle', async () => {
      await expect(harness.service.updateAccount(1, { currentPassword: 'wrong', username: 'renamed', githubHandle: 'x' }))
        .rejects.toThrow(new BadRequestException('Invalid current password'));

      expect(harness.abuseGuard.registerFailure).toHaveBeenCalledWith(1);
      expect(harness.userRepository.save).not.toHaveBeenCalled();
    });

    it('stores no handle when a managed field is refused', async () => {
      harness.authService.assertAvailableForUpdate.mockRejectedValue(new ConflictException('Username already in use'));

      await expect(harness.service.updateAccount(1, {
        currentPassword: 'current-password', username: 'taken', githubHandle: 'darthjee',
      })).rejects.toThrow(ConflictException);

      expect(harness.userRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('updateAccount, managed edit without currentPassword', () => {
    it('answers 400 and counts a failure', async () => {
      await expect(harness.service.updateAccount(1, { email: 'new@example.com' }))
        .rejects.toThrow(new BadRequestException('currentPassword is required'));

      expect(harness.abuseGuard.registerFailure).toHaveBeenCalledWith(1);
    });
  });

  describe('when the caller is the default user (feature enabled)', () => {
    beforeEach(() => {
      harness.rebuildService(defaultUserServiceDouble(1));
    });

    it('applies a handle-only edit', async () => {
      await expect(harness.service.updateAccount(1, { githubHandle: 'darthjee' }))
        .resolves.toMatchObject({ githubHandle: 'darthjee' });
    });

    it('refuses a mixed edit whole with 409, before the lockout and the password check', async () => {
      await expectDefaultUserManaged(harness.service.updateAccount(1, { username: 'renamed', githubHandle: 'darthjee' }));

      expect(harness.abuseGuard.isLockedOut).not.toHaveBeenCalled();
      expect(harness.userRepository.findOneBy).not.toHaveBeenCalled();
      expect(harness.userRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('when the feature is disabled', () => {
    it('lets a user previously synchronized as default user edit the handle and managed fields', async () => {
      await expect(harness.service.updateAccount(1, {
        currentPassword: 'current-password', username: 'renamed', githubHandle: 'darthjee',
      })).resolves.toEqual({ username: 'renamed', email: 'darthjee@example.com', githubHandle: 'darthjee' });
    });
  });

  describe('getAccount', () => {
    it('returns the session user\'s own { username, email, githubHandle }', async () => {
      harness.user.githubHandle = 'darthjee';

      await expect(harness.service.getAccount(1))
        .resolves.toEqual({ username: 'darthjee', email: 'darthjee@example.com', githubHandle: 'darthjee' });
      expect(harness.userRepository.findOneBy).toHaveBeenCalledWith({ id: 1 });
    });

    it('returns a null githubHandle when unset', async () => {
      await expect(harness.service.getAccount(1)).resolves.toMatchObject({ githubHandle: null });
    });

    it('answers 401 when the user no longer exists', async () => {
      harness.userRepository.findOneBy.mockResolvedValue(null);

      await expect(harness.service.getAccount(1)).rejects.toThrow(new UnauthorizedException('Invalid session'));
    });
  });
});

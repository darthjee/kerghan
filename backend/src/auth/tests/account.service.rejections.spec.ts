import { BadRequestException, ConflictException, HttpException, UnauthorizedException } from '@nestjs/common';
import { useAccountServiceHarness } from './support/account-service-harness.js';
import { LockedException } from '../../core/locked.exception.js';

describe('AccountService', () => {
  const harness = useAccountServiceHarness();

  describe('updateAccount', () => {
    describe('when the current password is wrong', () => {
      it('rejects with BadRequestException and does not save any changes', async () => {
        await expect(
          harness.service.updateAccount(1, { currentPassword: 'wrong-password', username: 'new-username' }),
        ).rejects.toThrow(new BadRequestException('Invalid current password'));

        expect(harness.userRepository.save).not.toHaveBeenCalled();
      });

      it('registers a failure with the abuse guard', async () => {
        await expect(
          harness.service.updateAccount(1, { currentPassword: 'wrong-password', username: 'new-username' }),
        ).rejects.toThrow(BadRequestException);

        expect(harness.abuseGuard.registerFailure).toHaveBeenCalledWith(1);
      });

      it('revokes no sessions, even for a password change', async () => {
        await expect(
          harness.service.updateAccount(1, {
            currentPassword: 'wrong-password',
            newPassword: 'brand-new-password',
          }, 'current-refresh-token'),
        ).rejects.toThrow(BadRequestException);

        expect(harness.tokenService.revokeUserTokens).not.toHaveBeenCalled();
      });
    });

    describe('when the new username is already taken by another user', () => {
      beforeEach(() => {
        harness.authService.assertAvailableForUpdate.mockRejectedValue(
          new ConflictException('Username already in use'),
        );
      });

      it('rejects with ConflictException and does not save any changes', async () => {
        await expect(
          harness.service.updateAccount(1, { currentPassword: 'current-password', username: 'taken-username' }),
        ).rejects.toThrow(new ConflictException('Username already in use'));

        expect(harness.userRepository.save).not.toHaveBeenCalled();
      });

      it('registers a failure with the abuse guard', async () => {
        await expect(
          harness.service.updateAccount(1, { currentPassword: 'current-password', username: 'taken-username' }),
        ).rejects.toThrow(ConflictException);

        expect(harness.abuseGuard.registerFailure).toHaveBeenCalledWith(1);
      });

      it('revokes no sessions, even for a password change', async () => {
        await expect(
          harness.service.updateAccount(1, {
            currentPassword: 'current-password',
            username: 'taken-username',
            newPassword: 'brand-new-password',
          }),
        ).rejects.toThrow(ConflictException);

        expect(harness.tokenService.revokeUserTokens).not.toHaveBeenCalled();
      });
    });

    describe('when the new email is already taken by another user', () => {
      beforeEach(() => {
        harness.authService.assertAvailableForUpdate.mockRejectedValue(
          new ConflictException('Email already in use'),
        );
      });

      it('rejects with ConflictException and does not save any changes', async () => {
        await expect(
          harness.service.updateAccount(1, { currentPassword: 'current-password', email: 'taken@example.com' }),
        ).rejects.toThrow(new ConflictException('Email already in use'));

        expect(harness.userRepository.save).not.toHaveBeenCalled();
      });

      it('registers a failure with the abuse guard', async () => {
        await expect(
          harness.service.updateAccount(1, { currentPassword: 'current-password', email: 'taken@example.com' }),
        ).rejects.toThrow(ConflictException);

        expect(harness.abuseGuard.registerFailure).toHaveBeenCalledWith(1);
      });
    });

    describe('when the caller is locked out', () => {
      beforeEach(() => {
        harness.abuseGuard.isLockedOut.mockResolvedValue(true);
      });

      it('rejects with a 423 LockedException without loading the user', async () => {
        await expect(
          harness.service.updateAccount(1, { currentPassword: 'current-password', username: 'new-username' }),
        ).rejects.toThrow(new LockedException('Account temporarily locked due to too many failed attempts'));

        expect(harness.userRepository.findOneBy).not.toHaveBeenCalled();
      });

      it('rejects with status 423', async () => {
        try {
          await harness.service.updateAccount(1, { currentPassword: 'current-password', username: 'new-username' });
          throw new Error('expected updateAccount to reject');
        } catch (error) {
          expect((error as HttpException).getStatus()).toBe(423);
        }
      });

      it('does not register another failure or save any changes', async () => {
        await expect(
          harness.service.updateAccount(1, { currentPassword: 'current-password', username: 'new-username' }),
        ).rejects.toThrow(HttpException);

        expect(harness.abuseGuard.registerFailure).not.toHaveBeenCalled();
        expect(harness.userRepository.save).not.toHaveBeenCalled();
      });
    });

    describe('when no username, email, or newPassword is provided', () => {
      it('rejects with BadRequestException without loading the user', async () => {
        await expect(
          harness.service.updateAccount(1, { currentPassword: 'current-password' }),
        ).rejects.toThrow(BadRequestException);

        expect(harness.userRepository.findOneBy).not.toHaveBeenCalled();
      });
    });

    describe('when the session no longer matches a real user', () => {
      beforeEach(() => {
        harness.userRepository.findOneBy.mockResolvedValue(null);
      });

      it('rejects with UnauthorizedException', async () => {
        await expect(
          harness.service.updateAccount(999, { currentPassword: 'current-password', username: 'new-username' }),
        ).rejects.toThrow(UnauthorizedException);
      });
    });
  });
});

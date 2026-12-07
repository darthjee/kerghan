import { BadRequestException } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { PasswordResetToken } from '../entities/password-reset-token.entity.js';
import { User } from '../entities/user.entity.js';
import { PasswordResetService } from '../password-reset.service.js';
import { RepoMock } from './repo-mock.test-support.js';
import {
  activePasswordResetToken,
  createPasswordResetServiceHarness,
} from './support/password-reset-service-harness.js';

describe('PasswordResetService', () => {
  let userRepository: RepoMock<User>;
  let passwordResetTokenRepository: RepoMock<PasswordResetToken>;
  let service: PasswordResetService;

  beforeEach(() => {
    ({ userRepository, passwordResetTokenRepository, service } = createPasswordResetServiceHarness());
  });

  describe('resetPassword', () => {
    const activeToken = activePasswordResetToken(1);

    describe('when the token is active', () => {
      beforeEach(() => {
        passwordResetTokenRepository.findOneBy.mockResolvedValue(activeToken);
      });

      it('resolves with the token owner\'s user id', async () => {
        await expect(
          service.resetPassword({ token: 'a-token', password: 'new-password' }),
        ).resolves.toBe(1);
      });

      it('updates the user with a freshly hashed password digest', async () => {
        await service.resetPassword({ token: 'a-token', password: 'new-password' });

        const [userId, { passwordDigest }] = userRepository.update.mock.calls[0];

        expect(userId).toBe(1);
        expect(passwordDigest).not.toBe('new-password');
        await expect(bcrypt.compare('new-password', passwordDigest)).resolves.toBe(true);
      });

      it('marks the token used', async () => {
        await service.resetPassword({ token: 'a-token', password: 'new-password' });

        expect(passwordResetTokenRepository.update).toHaveBeenCalledWith(10, {
          usedAt: expect.any(Date),
        });
      });
    });

    describe('when the active token belongs to a denied user', () => {
      beforeEach(() => {
        passwordResetTokenRepository.findOneBy.mockResolvedValue(activeToken);
        userRepository.findOneBy.mockResolvedValue({ id: 1, status: 'denied' } as User);
      });

      it('rejects with the uniform invalid-token error', async () => {
        await expect(service.resetPassword({ token: 'a-token', password: 'new-password' }))
          .rejects.toThrow(new BadRequestException('Invalid or expired token'));
      });

      it('changes no password and leaves the token unused', async () => {
        await service.resetPassword({ token: 'a-token', password: 'new-password' }).catch(() => undefined);

        expect(userRepository.update).not.toHaveBeenCalled();
        expect(passwordResetTokenRepository.update).not.toHaveBeenCalled();
      });
    });

    describe('when the active token belongs to a pending user', () => {
      it('resets the password without touching the status', async () => {
        passwordResetTokenRepository.findOneBy.mockResolvedValue(activeToken);
        userRepository.findOneBy.mockResolvedValue({ id: 1, status: 'pending' } as User);

        await expect(service.resetPassword({ token: 'a-token', password: 'new-password' })).resolves.toBe(1);

        expect(userRepository.findOneBy).toHaveBeenCalledWith({ id: 1 });
        expect(userRepository.update).toHaveBeenCalledWith(1, { passwordDigest: expect.any(String) });
      });
    });

    describe('when the token is unknown', () => {
      beforeEach(() => {
        passwordResetTokenRepository.findOneBy.mockResolvedValue(null);
      });

      it('rejects with BadRequestException', async () => {
        await expect(
          service.resetPassword({ token: 'unknown-token', password: 'new-password' }),
        ).rejects.toThrow(new BadRequestException('Invalid or expired token'));
      });
    });

    describe('when the token was already used', () => {
      beforeEach(() => {
        passwordResetTokenRepository.findOneBy.mockResolvedValue({ ...activeToken, usedAt: new Date() });
      });

      it('rejects with the same BadRequestException, preventing replay', async () => {
        await expect(
          service.resetPassword({ token: 'used-token', password: 'new-password' }),
        ).rejects.toThrow(new BadRequestException('Invalid or expired token'));
      });
    });

    describe('when the token has expired', () => {
      beforeEach(() => {
        passwordResetTokenRepository.findOneBy.mockResolvedValue({
          ...activeToken,
          expiresAt: new Date(Date.now() - 1000),
        });
      });

      it('rejects with the same BadRequestException', async () => {
        await expect(
          service.resetPassword({ token: 'expired-token', password: 'new-password' }),
        ).rejects.toThrow(new BadRequestException('Invalid or expired token'));
      });
    });
  });
});

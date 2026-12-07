import { PasswordResetToken } from '../entities/password-reset-token.entity.js';
import { User } from '../entities/user.entity.js';
import { PasswordResetService } from '../password-reset.service.js';
import { RepoMock } from './repo-mock.test-support.js';
import {
  createPasswordResetServiceHarness,
  PasswordResetLoggerDouble,
  passwordResetUser,
} from './support/password-reset-service-harness.js';

describe('PasswordResetService', () => {
  let userRepository: RepoMock<User>;
  let passwordResetTokenRepository: RepoMock<PasswordResetToken>;
  let eventEmitter: { emit: jest.Mock };
  let logger: PasswordResetLoggerDouble;
  let service: PasswordResetService;

  beforeEach(() => {
    ({ userRepository, passwordResetTokenRepository, eventEmitter, logger, service } =
      createPasswordResetServiceHarness());
  });

  describe('recover', () => {
    const user = passwordResetUser;

    it('logs that a password recovery was requested', async () => {
      userRepository.findOneBy.mockResolvedValue(null);

      await service.recover({ email: 'nobody@example.com' });

      expect(logger.info).toHaveBeenCalledWith('password recovery requested', {
        context: 'PasswordResetService',
      });
    });

    describe('when the email matches an account', () => {
      beforeEach(() => {
        userRepository.findOneBy.mockResolvedValue(user);
      });

      it('creates a password-reset token hashed for that user', async () => {
        await service.recover({ email: 'darthjee@example.com' });

        expect(passwordResetTokenRepository.save).toHaveBeenCalledWith(
          expect.objectContaining({ userId: 1, tokenHash: expect.any(String), usedAt: null }),
        );
      });

      it('emits a password-recovery.requested event with the reset URL', async () => {
        await service.recover({ email: 'darthjee@example.com' });

        expect(eventEmitter.emit).toHaveBeenCalledWith(
          'password-recovery.requested',
          expect.objectContaining({
            userId: 1,
            token: expect.any(String),
            resetUrl: expect.stringMatching(/^http:\/\/localhost:3000\/#\/recover-password\?token=.+$/),
            email: 'darthjee@example.com',
          }),
        );
      });

      it('never persists the plaintext token', async () => {
        await service.recover({ email: 'darthjee@example.com' });

        const savedTokenHash = passwordResetTokenRepository.save.mock.calls[0][0].tokenHash;
        const emittedToken = eventEmitter.emit.mock.calls[0][1].token;

        expect(savedTokenHash).not.toBe(emittedToken);
      });

      it('logs that the recovery user was found', async () => {
        await service.recover({ email: 'darthjee@example.com' });

        expect(logger.info).toHaveBeenCalledWith('password recovery user found', {
          context: 'PasswordResetService',
          email: 'darthjee@example.com',
          userId: 1,
        });
      });
    });

    describe('when the email matches a pending account', () => {
      it('creates a token and emits the event as usual', async () => {
        userRepository.findOneBy.mockResolvedValue({ ...user, status: 'pending' } as User);

        await service.recover({ email: 'darthjee@example.com' });

        expect(passwordResetTokenRepository.save).toHaveBeenCalled();
        expect(eventEmitter.emit).toHaveBeenCalledWith('password-recovery.requested', expect.anything());
      });
    });

    describe('when the email matches a denied account', () => {
      beforeEach(() => {
        userRepository.findOneBy.mockResolvedValue({ ...user, status: 'denied' } as User);
      });

      it('resolves like an unknown email, creating no token and emitting no event', async () => {
        await expect(service.recover({ email: 'darthjee@example.com' })).resolves.toBeUndefined();

        expect(passwordResetTokenRepository.save).not.toHaveBeenCalled();
        expect(eventEmitter.emit).not.toHaveBeenCalled();
      });

      it('logs it as "user not found", with no user id', async () => {
        await service.recover({ email: 'darthjee@example.com' });

        expect(logger.info).toHaveBeenCalledWith('password recovery user not found', {
          context: 'PasswordResetService',
          email: 'darthjee@example.com',
        });
        expect(logger.info).not.toHaveBeenCalledWith('password recovery user found', expect.anything());
      });
    });

    describe('when the email does not match an account', () => {
      beforeEach(() => {
        userRepository.findOneBy.mockResolvedValue(null);
      });

      it('resolves without throwing', async () => {
        await expect(service.recover({ email: 'nobody@example.com' })).resolves.toBeUndefined();
      });

      it('creates no password-reset token', async () => {
        await service.recover({ email: 'nobody@example.com' });

        expect(passwordResetTokenRepository.save).not.toHaveBeenCalled();
      });

      it('emits no event', async () => {
        await service.recover({ email: 'nobody@example.com' });

        expect(eventEmitter.emit).not.toHaveBeenCalled();
      });

      it('logs that the recovery user was not found', async () => {
        await service.recover({ email: 'nobody@example.com' });

        expect(logger.info).toHaveBeenCalledWith('password recovery user not found', {
          context: 'PasswordResetService',
          email: 'nobody@example.com',
        });
      });
    });
  });
});

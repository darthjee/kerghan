import { IsNull, LessThan, Not } from 'typeorm';
import { PasswordResetToken } from '../entities/password-reset-token.entity.js';
import { PasswordResetService } from '../password-reset.service.js';
import { RepoMock } from './repo-mock.test-support.js';
import { createInMemoryRepo } from './support/in-memory-repo.js';
import {
  createPasswordResetServiceHarness,
  PasswordResetServiceHarness,
  passwordResetUser,
} from './support/password-reset-service-harness.js';

describe('PasswordResetService', () => {
  let harness: PasswordResetServiceHarness;
  let passwordResetTokenRepository: RepoMock<PasswordResetToken>;
  let eventEmitter: { emit: jest.Mock };
  let service: PasswordResetService;

  beforeEach(() => {
    harness = createPasswordResetServiceHarness();
    ({ passwordResetTokenRepository, eventEmitter, service } = harness);
  });

  describe('issueToken', () => {
    const user = passwordResetUser;

    it('creates a password-reset token hashed for that user', async () => {
      await service.issueToken(user);

      expect(passwordResetTokenRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({ userId: 1, tokenHash: expect.any(String), usedAt: null }),
      );
    });

    it('resolves with the plaintext token and a matching reset URL', async () => {
      const result = await service.issueToken(user);

      expect(result.resetUrl).toBe(`http://localhost:3000/#/recover-password?token=${result.token}`);
    });

    it('never persists the plaintext token', async () => {
      const result = await service.issueToken(user);

      const savedTokenHash = passwordResetTokenRepository.save.mock.calls[0][0].tokenHash;

      expect(savedTokenHash).not.toBe(result.token);
    });

    it('does not emit any event', async () => {
      await service.issueToken(user);

      expect(eventEmitter.emit).not.toHaveBeenCalled();
    });

    it('prunes the user\'s expired and used rows before saving', async () => {
      await service.issueToken(user);

      expect(passwordResetTokenRepository.delete).toHaveBeenCalledWith({
        userId: 1,
        expiresAt: LessThan(expect.any(Date)),
      });
      expect(passwordResetTokenRepository.delete).toHaveBeenCalledWith({ userId: 1, usedAt: Not(IsNull()) });
      expect(passwordResetTokenRepository.delete.mock.invocationCallOrder[1])
        .toBeLessThan(passwordResetTokenRepository.save.mock.invocationCallOrder[0]);
    });

    describe('pruning against a token store', () => {
      let tokenRepo: ReturnType<typeof createInMemoryRepo<PasswordResetToken>>;
      let subject: PasswordResetService;

      const seed = (attrs: Partial<PasswordResetToken>): PasswordResetToken => {
        const row = {
          userId: 1,
          tokenHash: `hash-${tokenRepo.rows.length}`,
          expiresAt: new Date(Date.now() + 60_000),
          usedAt: null,
          ...attrs,
        } as PasswordResetToken;

        tokenRepo.rows.push(row);

        return row;
      };

      beforeEach(() => {
        tokenRepo = createInMemoryRepo<PasswordResetToken>();
        subject = harness.buildService({ tokenRepository: tokenRepo });
      });

      it('removes the user\'s expired row', async () => {
        const expired = seed({ expiresAt: new Date(Date.now() - 1000) });

        await subject.issueToken(user);

        expect(tokenRepo.rows).not.toContain(expired);
      });

      it('removes the user\'s used row', async () => {
        const used = seed({ usedAt: new Date() });

        await subject.issueToken(user);

        expect(tokenRepo.rows).not.toContain(used);
      });

      it('keeps the user\'s still-active row', async () => {
        const active = seed({});

        await subject.issueToken(user);

        expect(tokenRepo.rows).toContain(active);
      });

      it('keeps other users\' expired and used rows', async () => {
        const othersExpired = seed({ userId: 2, expiresAt: new Date(Date.now() - 1000) });
        const othersUsed = seed({ userId: 2, usedAt: new Date() });

        await subject.issueToken(user);

        expect(tokenRepo.rows).toEqual(expect.arrayContaining([othersExpired, othersUsed]));
      });

      it('mints a token that still works for resetPassword', async () => {
        seed({ expiresAt: new Date(Date.now() - 1000) });
        seed({ usedAt: new Date() });

        const { token } = await subject.issueToken(user);

        await expect(subject.resetPassword({ token, password: 'new-password' })).resolves.toBe(1);
      });
    });
  });
});

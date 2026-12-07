import { NotFoundException } from '@nestjs/common';
import { User } from '../entities/user.entity.js';
import { AdminServiceHarness, buildAdminServiceHarness } from './support/admin-service-harness.js';

describe('AdminService', () => {
  let ctx: AdminServiceHarness;

  beforeEach(() => {
    ctx = buildAdminServiceHarness();
  });

  describe('generateRecoveryLink', () => {
    const user = { id: 1, username: 'darthjee', email: 'darthjee@example.com' } as User;

    describe('when the user exists', () => {
      beforeEach(() => {
        ctx.userRepository.findOneBy.mockResolvedValue(user);
        ctx.passwordResetService.issueToken.mockResolvedValue({
          token: 'plaintext-token',
          resetUrl: 'http://localhost:3000/#/recover-password?token=plaintext-token',
        });
      });

      it('mints a token for that user and returns its resetUrl', async () => {
        await expect(ctx.service.generateRecoveryLink(1)).resolves.toEqual({
          resetUrl: 'http://localhost:3000/#/recover-password?token=plaintext-token',
        });
        expect(ctx.passwordResetService.issueToken).toHaveBeenCalledWith(user);
      });
    });

    describe('when the user does not exist', () => {
      beforeEach(() => {
        ctx.userRepository.findOneBy.mockResolvedValue(null);
      });

      it('rejects with NotFoundException', async () => {
        await expect(ctx.service.generateRecoveryLink(404)).rejects.toThrow(NotFoundException);
        expect(ctx.passwordResetService.issueToken).not.toHaveBeenCalled();
      });
    });
  });

  describe('sendRecoveryEmail', () => {
    const user = { id: 1, username: 'darthjee', email: 'darthjee@example.com' } as User;

    describe('when the user does not exist', () => {
      beforeEach(() => {
        ctx.userRepository.findOneBy.mockResolvedValue(null);
      });

      it('rejects with NotFoundException without minting a token', async () => {
        await expect(ctx.service.sendRecoveryEmail(404)).rejects.toThrow(NotFoundException);
        expect(ctx.passwordResetService.issueToken).not.toHaveBeenCalled();
      });
    });

    describe('when the user exists', () => {
      beforeEach(() => {
        ctx.userRepository.findOneBy.mockResolvedValue(user);
        ctx.passwordResetService.issueToken.mockResolvedValue({
          token: 'plaintext-token',
          resetUrl: 'http://localhost:3000/#/recover-password?token=plaintext-token',
        });
      });

      describe('and the mail transport accepts the message', () => {
        beforeEach(() => {
          ctx.mailService.sendEmailTemplate.mockResolvedValue({ status: 'sent', messageId: 'abc' });
        });

        it('resolves with sent: true', async () => {
          await expect(ctx.service.sendRecoveryEmail(1)).resolves.toEqual({ sent: true });
        });

        it('sends to the user email with the recovery email content', async () => {
          await ctx.service.sendRecoveryEmail(1);

          expect(ctx.mailService.sendEmailTemplate).toHaveBeenCalledWith({
            to: 'darthjee@example.com',
            template: 'password-recovery',
            variables: {
              resetUrl: expect.stringContaining(
                'http://localhost:3000/#/recover-password?token=plaintext-token',
              ),
            },
          });
        });
      });

      describe('and email is disabled (skipped)', () => {
        beforeEach(() => {
          ctx.mailService.sendEmailTemplate.mockResolvedValue({ status: 'skipped' });
        });

        it('resolves with sent: false', async () => {
          await expect(ctx.service.sendRecoveryEmail(1)).resolves.toEqual({ sent: false });
        });
      });

      describe('and the mail transport throws', () => {
        beforeEach(() => {
          ctx.mailService.sendEmailTemplate.mockRejectedValue(new Error('smtp exploded'));
        });

        it('resolves with sent: false rather than propagating the error', async () => {
          await expect(ctx.service.sendRecoveryEmail(1)).resolves.toEqual({ sent: false });
        });
      });
    });
  });
});

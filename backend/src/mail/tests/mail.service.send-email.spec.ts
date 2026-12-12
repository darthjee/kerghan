import { enabledConfig, useMailServiceHarness, validParams } from './support/mail-service-harness.js';

describe('MailService', () => {
  const harness = useMailServiceHarness();

  describe('sendEmail', () => {
    describe('when enabled and the delivery succeeds', () => {
      beforeEach(() => {
        harness.deliver.mockResolvedValue({ messageId: 'abc' });
      });

      it('calls the resolved method once with the message fields and returns a sent result', async () => {
        const service = harness.makeService(enabledConfig);

        const result = await service.sendEmail({ ...validParams });

        expect(harness.deliver).toHaveBeenCalledTimes(1);
        expect(harness.deliver).toHaveBeenCalledWith({
          from: 'no-reply@kerghan.local',
          to: 'user@example.com',
          subject: 'Subject line',
          text: 'PLAIN_BODY_SECRET',
          html: '<p>HTML_BODY_SECRET</p>',
        });
        expect(result).toEqual({ status: 'sent', method: 'native', messageId: 'abc' });
      });

      it('falls back to the configured from address when params omit it', async () => {
        const service = harness.makeService(enabledConfig);

        await service.sendEmail({ ...validParams });

        expect(harness.deliver).toHaveBeenCalledWith(expect.objectContaining({ from: 'no-reply@kerghan.local' }));
      });
    });

    describe('when delivery rejects', () => {
      it('rejects with the same error and logs the method without leaking the bodies', async () => {
        const error = new Error('transport exploded');
        harness.deliver.mockRejectedValue(error);
        const service = harness.makeService(enabledConfig);

        await expect(service.sendEmail({ ...validParams })).rejects.toBe(error);

        expect(harness.logger.error).toHaveBeenCalledTimes(1);
        const [, attrs] = harness.logger.error.mock.calls[0] as [string, Record<string, unknown>];
        expect(attrs.reason).toBe('transport exploded');
        expect(attrs.method).toBe('native');
        expect(JSON.stringify(attrs)).not.toContain('PLAIN_BODY_SECRET');
        expect(JSON.stringify(attrs)).not.toContain('HTML_BODY_SECRET');
        expect(attrs.reason).not.toContain('Error:');
      });
    });

    describe('when the recipient is rejected', () => {
      it('propagates the rejection naming the rejected recipient', async () => {
        harness.deliver.mockRejectedValue(new Error('mail: recipient rejected: user@example.com'));
        const service = harness.makeService(enabledConfig);

        await expect(service.sendEmail({ ...validParams })).rejects.toThrow('user@example.com');
      });
    });

    describe('when the to field is blank', () => {
      it.each([['empty', ''], ['whitespace', '   ']])('rejects without calling deliver (%s)', async (_label, to) => {
        const service = harness.makeService(enabledConfig);

        await expect(service.sendEmail({ ...validParams, to })).rejects.toThrow("mail: 'to' is required");
        expect(harness.deliver).not.toHaveBeenCalled();
      });
    });

    describe('when a header field contains a newline', () => {
      it('rejects via the header-injection guard without calling deliver', async () => {
        const service = harness.makeService(enabledConfig);

        await expect(
          service.sendEmail({ ...validParams, subject: 'Hi\nBcc: evil@example.com' }),
        ).rejects.toThrow('mail: header field contains a newline');
        expect(harness.deliver).not.toHaveBeenCalled();
      });
    });
  });
});

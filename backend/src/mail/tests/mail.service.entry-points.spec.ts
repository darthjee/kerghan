import {
  disabledConfig,
  enabledConfig,
  entryPoints,
  useMailServiceHarness,
} from './support/mail-service-harness.js';

describe('MailService', () => {
  const harness = useMailServiceHarness();

  describe.each(entryPoints)('$name', ({ call, sentSubject, skipLogAttr }) => {
    describe('when enabled and the delivery succeeds', () => {
      beforeEach(() => {
        harness.deliver.mockResolvedValue({ messageId: 'abc' });
      });

      it('uses the per-call method when params provide one', async () => {
        const otherDeliver = jest.fn().mockResolvedValue({ messageId: 'xyz' });
        const service = harness.makeService(enabledConfig, {
          native: { deliver: harness.deliver },
          other: { deliver: otherDeliver },
        });

        const result = await call(service, { method: 'other' });

        expect(harness.deliver).not.toHaveBeenCalled();
        expect(otherDeliver).toHaveBeenCalledTimes(1);
        expect(result).toEqual({ status: 'sent', method: 'other', messageId: 'xyz' });
      });

      it('uses an explicit from address when params provide one', async () => {
        const service = harness.makeService(enabledConfig);

        await call(service, { from: 'alerts@kerghan.local' });

        expect(harness.deliver).toHaveBeenCalledWith(expect.objectContaining({ from: 'alerts@kerghan.local' }));
      });

      it('logs a debug line confirming the enabled flag check passed before sending', async () => {
        const service = harness.makeService(enabledConfig);

        await call(service);

        expect(harness.logger.debug).toHaveBeenCalledWith(
          'email enabled; sending',
          expect.objectContaining({
            context: 'MailService',
            to: 'user@example.com',
            subject: sentSubject,
            method: 'native',
          }),
        );
        expect(harness.logger.info).not.toHaveBeenCalled();
        expect(harness.logger.warn).not.toHaveBeenCalled();
      });
    });

    describe('when email is disabled', () => {
      it('skips the send, logs a debug line carrying the method and never touches a method', async () => {
        const service = harness.makeService(disabledConfig);

        const result = await call(service);

        expect(result).toEqual({ status: 'skipped', method: 'native' });
        expect(harness.deliver).not.toHaveBeenCalled();
        expect(harness.logger.debug).toHaveBeenCalledWith(
          'email disabled; skipping send',
          expect.objectContaining({
            context: 'MailService',
            to: 'user@example.com',
            ...skipLogAttr,
            method: 'native',
          }),
        );
      });

      it('still throws for an unknown method even though nothing else would happen', async () => {
        const service = harness.makeService(disabledConfig);

        await expect(call(service, { method: 'carrier-pigeon' })).rejects.toThrow(
          'mail: unknown method: carrier-pigeon',
        );
        expect(harness.deliver).not.toHaveBeenCalled();
      });
    });

    describe('when the method is unknown', () => {
      it('rejects before any delivery attempt', async () => {
        const service = harness.makeService(enabledConfig);

        await expect(call(service, { method: 'carrier-pigeon' })).rejects.toThrow(
          'mail: unknown method: carrier-pigeon',
        );
        expect(harness.deliver).not.toHaveBeenCalled();
      });
    });

    describe('when delivery fails', () => {
      it('does not leak the bodies into the failure log', async () => {
        harness.deliver.mockRejectedValue(new Error('boom'));
        const service = harness.makeService(enabledConfig);

        await expect(call(service)).rejects.toThrow('boom');

        const [, attrs] = harness.logger.error.mock.calls[0] as [string, Record<string, unknown>];
        expect(JSON.stringify(attrs)).not.toContain('PLAIN_BODY_SECRET');
        expect(JSON.stringify(attrs)).not.toContain('HTML_BODY_SECRET');
      });

      it('stringifies a non-Error rejection for the failure log', async () => {
        harness.deliver.mockRejectedValue('plain string failure');
        const service = harness.makeService(enabledConfig);

        await expect(call(service)).rejects.toBe('plain string failure');

        const [, attrs] = harness.logger.error.mock.calls[0] as [string, Record<string, unknown>];
        expect(attrs.reason).toBe('plain string failure');
      });
    });
  });
});

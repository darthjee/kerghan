import {
  disabledConfig,
  enabledConfig,
  templateParams,
  useMailServiceHarness,
} from './support/mail-service-harness.js';

describe('MailService', () => {
  const harness = useMailServiceHarness();

  describe('sendEmailTemplate', () => {
    describe('when enabled', () => {
      beforeEach(() => {
        harness.deliver.mockResolvedValue({ messageId: 'abc' });
      });

      it('renders the template and delegates to the resolved method', async () => {
        const service = harness.makeService(enabledConfig);

        const result = await service.sendEmailTemplate({ ...templateParams });

        expect(harness.deliver).toHaveBeenCalledTimes(1);
        expect(harness.deliver).toHaveBeenCalledWith({
          from: 'no-reply@kerghan.local',
          to: 'user@example.com',
          subject: 'Hi Sam',
          text: 'Body Sam PLAIN_BODY_SECRET',
          html: '<p>Sam HTML_BODY_SECRET</p>',
        });
        expect(result).toEqual({ status: 'sent', method: 'native', messageId: 'abc' });
      });

      it('rejects for an unknown template without calling deliver', async () => {
        const service = harness.makeService(enabledConfig);

        await expect(
          service.sendEmailTemplate({ ...templateParams, template: 'nope' }),
        ).rejects.toThrow('mail: unknown template: nope');
        expect(harness.deliver).not.toHaveBeenCalled();
      });

      it('rejects when a referenced variable is missing without calling deliver', async () => {
        const service = harness.makeService(enabledConfig);

        await expect(
          service.sendEmailTemplate({ ...templateParams, variables: {} }),
        ).rejects.toThrow("mail: template 'welcome' is missing variable 'name'");
        expect(harness.deliver).not.toHaveBeenCalled();
      });

      it('applies the header-injection guard to the rendered subject', async () => {
        const service = harness.makeService(enabledConfig);

        await expect(
          service.sendEmailTemplate({
            ...templateParams,
            variables: { name: 'x\nBcc: e@e' },
          }),
        ).rejects.toThrow('mail: header field contains a newline');
        expect(harness.deliver).not.toHaveBeenCalled();
      });
    });

    describe('when email is disabled', () => {
      it('skips before rendering, never rejecting on a would-be missing variable', async () => {
        const service = harness.makeService(disabledConfig);

        const result = await service.sendEmailTemplate({ ...templateParams, variables: {} });

        expect(result).toEqual({ status: 'skipped', method: 'native' });
        expect(harness.deliver).not.toHaveBeenCalled();
      });
    });
  });
});

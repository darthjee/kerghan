import { PidgeyError } from 'pidgey-client';
import { enabledConfig, useMailServiceHarness, validParams } from './support/mail-service-harness.js';

describe('MailService send failure log', () => {
  const harness = useMailServiceHarness();

  async function failWith(error: unknown): Promise<Record<string, unknown>> {
    harness.deliver.mockRejectedValue(error);

    await expect(harness.makeService(enabledConfig).sendEmail(validParams)).rejects.toBe(error);

    return harness.logger.error.mock.calls[0][1];
  }

  it('adds code, statusCode and possiblySent, never the body or the error', async () => {
    const error = new PidgeyError('boom', {
      code: 'SMTP_TIMEOUT', statusCode: 504, possiblySent: true, body: 'RESPONSE_BODY_SECRET',
    });

    const attributes = await failWith(error);

    expect(attributes).toStrictEqual({
      context: 'MailService',
      to: 'user@example.com',
      subject: 'Subject line',
      method: 'native',
      reason: 'boom',
      code: 'SMTP_TIMEOUT',
      statusCode: 504,
      possiblySent: true,
    });
    expect(JSON.stringify(attributes)).not.toContain('RESPONSE_BODY_SECRET');
  });

  it('keeps a false possiblySent and omits an absent statusCode', async () => {
    const attributes = await failWith(new PidgeyError('refused', { code: 'NETWORK_ERROR' }));

    expect(attributes).toMatchObject({ code: 'NETWORK_ERROR', possiblySent: false });
    expect(attributes).not.toHaveProperty('statusCode');
  });

  it.each([
    ['a plain Error', new Error('plain')],
    ['a thrown null', null],
  ])('adds no field for %s', async (_label, error) => {
    const attributes = await failWith(error);

    expect(Object.keys(attributes)).toEqual(['context', 'to', 'subject', 'method', 'reason']);
  });
});

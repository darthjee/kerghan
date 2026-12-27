import { PidgeyClient } from 'pidgey-client';
import type { MailConfig } from '../mail.config.js';
import { NativeEmailMethod } from '../mail.method.js';
import { createMailMethods, logMailState } from '../mail.methods.js';
import { PidgeyEmailMethod } from '../pidgey-email.method.js';
import { disabledConfig, enabledConfig, useMailServiceHarness, validParams } from './support/mail-service-harness.js';

jest.mock('pidgey-client', () => {
  const actual = jest.requireActual('pidgey-client');

  return {
    ...actual,
    PidgeyClient: jest.fn((options) => new actual.PidgeyClient(options)),
  };
});

const TOKEN = 'TOKEN_SECRET';

function pidgeyConfig(url = 'https://pidgey.example.com/mail', token = TOKEN): MailConfig {
  return {
    enabled: true,
    from: '',
    transport: null,
    pidgey: { url, token, timeoutMs: 30000 },
    method: 'pidgey',
  };
}

describe('createMailMethods', () => {
  const clientMock = PidgeyClient as unknown as jest.Mock;

  beforeEach(() => {
    clientMock.mockClear();
  });

  it('holds only the native method, building no client', () => {
    const methods = createMailMethods(enabledConfig, {} as never, '1.2.3');

    expect(Object.keys(methods)).toEqual(['native']);
    expect(methods.native).toBeInstanceOf(NativeEmailMethod);
    expect(clientMock).not.toHaveBeenCalled();
  });

  it('holds only the pidgey method, building the client with the library defaults', () => {
    const methods = createMailMethods(pidgeyConfig(), null, '1.2.3');

    expect(Object.keys(methods)).toEqual(['pidgey']);
    expect(methods.pidgey).toBeInstanceOf(PidgeyEmailMethod);
    expect(clientMock.mock.calls[0][0]).toStrictEqual({
      token: TOKEN,
      baseUrl: 'https://pidgey.example.com/mail',
      timeoutMs: 30000,
      application: 'kerghan/1.2.3',
    });
  });

  it('builds no client when disabled', () => {
    const methods = createMailMethods({ ...disabledConfig, method: 'pidgey' }, null, '1.2.3');

    expect(Object.keys(methods)).toEqual(['pidgey']);
    expect(clientMock).not.toHaveBeenCalled();
  });

  it.each([
    ['a plain http URL', 'http://pidgey.example.com', TOKEN],
    ['a malformed URL', 'not-a-url', TOKEN],
    ['a blank token', 'https://pidgey.example.com', ' '],
  ])('throws naming the Pidgey settings, without the token, on %s', (_label, url, token) => {
    let message = '';

    try {
      createMailMethods(pidgeyConfig(url, token), null, '1.2.3');
    } catch (err) {
      message = (err as Error).message;
    }

    expect(message).toContain('KERGHAN_EMAIL_PIDGEY_URL / KERGHAN_EMAIL_PIDGEY_TOKEN: ');
    expect(message).not.toContain(TOKEN);
  });

  it('rethrows any other construction error untouched', () => {
    const error = new Error('unexpected');
    clientMock.mockImplementationOnce(() => {
      throw error;
    });

    expect(() => createMailMethods(pidgeyConfig(), null, '1.2.3')).toThrow(error);
  });

  describe('when sending through the built client', () => {
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('identifies the application to Pidgey', async () => {
      const fetchSpy = jest.spyOn(global, 'fetch')
        .mockResolvedValue(new Response(JSON.stringify({ status: 'sent' }), { status: 200 }));
      const { pidgey } = createMailMethods(pidgeyConfig(), null, '1.2.3');

      await pidgey.deliver({ from: '', to: 'user@example.com', subject: 'Hi', text: 'Hello' });

      const [url, init] = fetchSpy.mock.calls[0] as [string, { headers: Record<string, string> }];
      expect(url).toBe('https://pidgey.example.com/mail/v1/messages');
      expect(init.headers['User-Agent']).toMatch(/^kerghan\/1\.2\.3 pidgey-client-node\//);
    });
  });
});

describe('MailService with a single-entry registry', () => {
  const harness = useMailServiceHarness();

  it.each([
    ['enabled', enabledConfig],
    ['disabled', disabledConfig],
  ])('rejects an override naming another method when %s', async (_label, config) => {
    const service = harness.makeService(config, createMailMethods(config, {} as never, '1.2.3'));

    await expect(service.sendEmail({ ...validParams, method: 'pidgey' })).rejects
      .toThrow('mail: unknown method: pidgey');
  });
});

describe('logMailState', () => {
  const info = jest.fn();
  const logger = { info } as never;

  beforeEach(() => {
    info.mockClear();
  });

  it('logs disabled email', () => {
    logMailState({ ...disabledConfig, method: 'pidgey' }, logger);

    expect(info).toHaveBeenCalledWith('outbound email disabled', { context: 'MailModule' });
  });

  it('logs the method and the SMTP host', () => {
    logMailState(enabledConfig, logger);

    expect(info).toHaveBeenCalledWith('outbound email enabled', {
      context: 'MailModule', method: 'native', host: 'smtp.example.com',
    });
  });

  it('logs the method and the Pidgey host only', () => {
    logMailState(pidgeyConfig(), logger);

    expect(info).toHaveBeenCalledWith('outbound email enabled', {
      context: 'MailModule', method: 'pidgey', host: 'pidgey.example.com',
    });
  });
});

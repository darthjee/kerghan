import { PidgeyEmailMethod } from '../pidgey-email.method.js';

const message = {
  from: 'ignored@kerghan.local',
  to: 'user@example.com',
  subject: 'Subject line',
  text: 'PLAIN_BODY_SECRET',
  html: '<p>HTML_BODY_SECRET</p>',
};

describe('PidgeyEmailMethod', () => {
  let send: jest.Mock;
  let method: PidgeyEmailMethod;

  beforeEach(() => {
    send = jest.fn().mockResolvedValue({ status: 'sent', replayed: false });
    method = new PidgeyEmailMethod({ send });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('sends only to, subject, text and html', async () => {
    await method.deliver({ ...message });

    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toStrictEqual({
      to: 'user@example.com',
      subject: 'Subject line',
      text: 'PLAIN_BODY_SECRET',
      html: '<p>HTML_BODY_SECRET</p>',
    });
  });

  it('bounds the whole call to 45s, setting no idempotency key', async () => {
    const signal = new AbortController().signal;
    const timeout = jest.spyOn(AbortSignal, 'timeout').mockReturnValue(signal);

    await method.deliver({ ...message });

    expect(timeout).toHaveBeenCalledWith(45000);
    expect(send.mock.calls[0][1]).toStrictEqual({ signal });
  });

  it('returns no message id', async () => {
    await expect(method.deliver({ ...message })).resolves.toStrictEqual({});
  });

  it('lets the client error through, without retrying', async () => {
    const error = new Error('send exploded');
    send.mockRejectedValue(error);

    await expect(method.deliver({ ...message })).rejects.toBe(error);
    expect(send).toHaveBeenCalledTimes(1);
  });
});

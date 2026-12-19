import { cliErrorMessage } from '../cli/cli-error-message.js';

describe('cliErrorMessage', () => {
  it('returns the message of an error', () => {
    expect(cliErrorMessage(new Error('boom'))).toBe('boom');
  });

  it('returns the code when the message is empty', () => {
    const error = Object.assign(new Error(''), { code: 'ECONNREFUSED' });

    expect(cliErrorMessage(error)).toBe('ECONNREFUSED');
  });

  it('returns the name when the message and the code are empty', () => {
    const error = new AggregateError([]);

    expect(cliErrorMessage(error)).toBe('AggregateError');
  });

  it('returns the name when the code is not a string', () => {
    const error = Object.assign(new TypeError(''), { code: 42 });

    expect(cliErrorMessage(error)).toBe('TypeError');
  });

  it('stringifies a value that is not an error', () => {
    expect(cliErrorMessage('plain failure')).toBe('plain failure');
    expect(cliErrorMessage(undefined)).toBe('undefined');
  });
});

import { HttpException } from '@nestjs/common';
import { ErrorCodes } from '../error-codes.js';
import { retryAfterSecondsOf } from '../http-exception.filter.js';
import { buildFilterHarness, FilterHarness } from './support/http-exception-filter-harness.js';

describe('HttpExceptionFilter', () => {
  let response: FilterHarness['response'];
  let catchAndGetBody: FilterHarness['catchAndGetBody'];

  beforeEach(() => {
    ({ response, catchAndGetBody } = buildFilterHarness());
  });

  describe('Retry-After header', () => {
    it('sets the header (rounded up) and the same value as error.retryAfterSeconds', () => {
      const body = catchAndGetBody(
        new HttpException(
          { code: ErrorCodes.INTEGRATION_TEST_COOLDOWN, message: 'wait', retryAfterSeconds: 12.2 },
          429,
        ),
      );

      expect(response.setHeader).toHaveBeenCalledWith('Retry-After', '13');
      expect(response.status).toHaveBeenCalledWith(429);
      expect(body.error).toEqual({ code: ErrorCodes.INTEGRATION_TEST_COOLDOWN, message: 'wait', retryAfterSeconds: 13 });
    });

    it('does not set the header nor the body field when no delay is attached', () => {
      const body = catchAndGetBody(new HttpException({ code: ErrorCodes.GITHUB_RATE_LIMITED, message: 'slow down' }, 503));

      expect(response.setHeader).not.toHaveBeenCalled();
      expect(JSON.stringify(body)).not.toContain('retryAfter');
    });

    it('does not expose an invalid delay in the body', () => {
      const body = catchAndGetBody(new HttpException({ message: 'x', retryAfterSeconds: -1 }, 429));

      expect(response.setHeader).not.toHaveBeenCalled();
      expect(JSON.stringify(body)).not.toContain('retryAfter');
    });

    it('does not set the header for a string response or a non-HTTP error', () => {
      catchAndGetBody(new HttpException('x', 429));
      catchAndGetBody(new Error('boom'));

      expect(response.setHeader).not.toHaveBeenCalled();
    });

    it.each([
      ['a string', '10'],
      ['a negative number', -1],
      ['NaN', Number.NaN],
      ['Infinity', Number.POSITIVE_INFINITY],
    ])('ignores %s as retryAfterSeconds', (_label, retryAfterSeconds) => {
      expect(retryAfterSecondsOf(new HttpException({ message: 'x', retryAfterSeconds }, 429))).toBeUndefined();
    });

    it('accepts zero', () => {
      expect(retryAfterSecondsOf(new HttpException({ message: 'x', retryAfterSeconds: 0 }, 429))).toBe(0);
    });
  });
});

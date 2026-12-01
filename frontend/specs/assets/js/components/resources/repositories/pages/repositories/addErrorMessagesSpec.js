import ApiError from '../../../../../../../../assets/js/client/ApiError.js';
import AddErrorMessages from '../../../../../../../../assets/js/components/resources/repositories/pages/repositories/addErrorMessages.js';

describe('AddErrorMessages', () => {
  it('maps a 404', () => {
    expect(AddErrorMessages.describe(new ApiError(404, 'x', 'NOT_FOUND')))
      .toEqual({ message: 'Repository not found on GitHub.' });
  });

  ['GITHUB_UNAVAILABLE', 'BAD_GATEWAY'].forEach((code) => {
    it(`maps a 502 carrying the ${code} code to the GitHub message`, () => {
      expect(AddErrorMessages.describe(new ApiError(502, 'x', code)).message)
        .toBe('GitHub is unavailable or rate limited — try again later.');
    });
  });

  it('falls back to the error message on a 502 without a code (backend unreachable)', () => {
    const message = 'Kerghan is temporarily unavailable. Please try again in a moment.';

    expect(AddErrorMessages.describe(new ApiError(502, message))).toEqual({ message });
  });

  it('maps a 503 with or without a code to the GitHub message', () => {
    expect(AddErrorMessages.describe(new ApiError(503, 'x')).message)
      .toBe('GitHub is unavailable or rate limited — try again later.');
    expect(AddErrorMessages.describe(new ApiError(503, 'x', 'GITHUB_UNAVAILABLE')).message)
      .toBe('GitHub is unavailable or rate limited — try again later.');
  });

  it('maps a 409 REPOSITORY_SOURCE_UNUSABLE with the Integrations link', () => {
    const result = AddErrorMessages.describe(new ApiError(409, 'x', 'REPOSITORY_SOURCE_UNUSABLE'));

    expect(result.message).toContain('Fix the integration');
    expect(result.link).toEqual({ href: '#/account/integrations', text: 'Integrations' });
  });

  it('maps a 429 with the retry seconds', () => {
    const error = new ApiError(429, 'x', 'REPOSITORY_ADD_RATE_LIMITED', undefined, undefined, 12);

    expect(AddErrorMessages.describe(error).message)
      .toBe('Too many repositories added — try again in 12 s.');
  });

  it('maps a 429 without retry seconds', () => {
    expect(AddErrorMessages.describe(new ApiError(429, 'x')).message)
      .toBe('Too many repositories added — try again shortly.');
  });

  it('falls back to the error message', () => {
    expect(AddErrorMessages.describe(new ApiError(500, 'Boom'))).toEqual({ message: 'Boom' });
  });

  it('falls back to a generic message', () => {
    expect(AddErrorMessages.describe(undefined)).toEqual({ message: 'Request failed' });
  });
});

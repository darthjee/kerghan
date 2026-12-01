import ApiClient from '../../../../assets/js/client/ApiClient.js';
import { fetchSequence } from '../../../support/fetchSequence.js';

const UNAVAILABLE = 'Kerghan is temporarily unavailable. Please try again in a moment.';

describe('ApiClient on a 502/504 (backend unavailable)', () => {
  let originalFetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('gives the unavailable message for an empty 504 and keeps the status', async () => {
    globalThis.fetch = fetchSequence([{ ok: false, status: 504, statusText: 'Gateway Timeout' }]);

    await expectAsync(ApiClient.postJson('/x.json', {}))
      .toBeRejectedWith(jasmine.objectContaining({ status: 504, message: UNAVAILABLE }));
  });

  it('gives the unavailable message for an empty 502 without a status text', async () => {
    globalThis.fetch = fetchSequence([{ ok: false, status: 502 }]);

    await expectAsync(ApiClient.postJson('/x.json', {}))
      .toBeRejectedWith(jasmine.objectContaining({ status: 502, message: UNAVAILABLE }));
  });

  it('gives the unavailable message when error.message is empty', async () => {
    globalThis.fetch = fetchSequence([{
      ok: false, status: 502, statusText: 'Bad Gateway', json: { error: { code: 'X', message: '' } },
    }]);

    await expectAsync(ApiClient.postJson('/x.json', {}))
      .toBeRejectedWith(jasmine.objectContaining({ status: 502, message: UNAVAILABLE, code: 'X' }));
  });

  it('keeps the body message on a 502 that carries error.message', async () => {
    globalThis.fetch = fetchSequence([{
      ok: false,
      status: 502,
      statusText: 'Bad Gateway',
      json: { error: { code: 'GITHUB_UNAVAILABLE', message: 'GitHub is down' }, statusCode: 502 },
    }]);

    await expectAsync(ApiClient.postJson('/x.json', {}))
      .toBeRejectedWith(jasmine.objectContaining(
        { status: 502, message: 'GitHub is down', code: 'GITHUB_UNAVAILABLE' },
      ));
  });

  it('keeps retryAfter on a 504 with a Retry-After header', async () => {
    globalThis.fetch = fetchSequence([{ ok: false, status: 504, headers: { 'Retry-After': '15' } }]);

    await expectAsync(ApiClient.postJson('/x.json', {}))
      .toBeRejectedWith(jasmine.objectContaining(
        { status: 504, message: UNAVAILABLE, retryAfter: 15, retryAfterSeconds: 15 },
      ));
  });

  it('gives the unavailable message through postJsonOnce for an empty 502', async () => {
    globalThis.fetch = fetchSequence([{ ok: false, status: 502, statusText: 'Bad Gateway' }]);

    await expectAsync(ApiClient.postJsonOnce('/x.json', {}))
      .toBeRejectedWith(jasmine.objectContaining({ status: 502, message: UNAVAILABLE }));
  });

  describe('regressions on other statuses', () => {
    [500, 503].forEach((status) => {
      it(`keeps the status text for an empty ${status}`, async () => {
        globalThis.fetch = fetchSequence([{ ok: false, status, statusText: 'Server Trouble' }]);

        await expectAsync(ApiClient.postJson('/x.json', {}))
          .toBeRejectedWith(jasmine.objectContaining({ status, message: 'Server Trouble' }));
      });

      it(`falls back to 'Request failed' for an empty ${status} without a status text`, async () => {
        globalThis.fetch = fetchSequence([{ ok: false, status }]);

        await expectAsync(ApiClient.postJson('/x.json', {}))
          .toBeRejectedWith(jasmine.objectContaining({ status, message: 'Request failed' }));
      });
    });
  });
});

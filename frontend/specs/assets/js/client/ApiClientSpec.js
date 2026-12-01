import ApiClient from '../../../../assets/js/client/ApiClient.js';
import ApiError from '../../../../assets/js/client/ApiError.js';
import LoginModalEvents from '../../../../assets/js/client/LoginModalEvents.js';
import { installFakeWindow, uninstallFakeWindow } from '../../../support/fakeWindow.js';
import { expectSessionExpired, fetchSequence, stubRefreshFlow } from '../../../support/fetchSequence.js';

function errorBody(statusCode, code, message, details) {
  return { error: { code, message, details }, statusCode, timestamp: '2026-09-28T12:00:00.000Z' };
}

const UNAVAILABLE = 'Kerghan is temporarily unavailable. Please try again in a moment.';

describe('ApiClient', () => {
  let originalFetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    installFakeWindow({ location: { hash: '' } });
    spyOn(LoginModalEvents, 'open');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    uninstallFakeWindow();
  });

  describe('.postJson', () => {
    it('posts a JSON body with same-origin credentials', async () => {
      globalThis.fetch = fetchSequence([{ ok: true, status: 200, json: { id: 1 } }]);

      await ApiClient.postJson('/accounts/register.json', { username: 'foo' });

      expect(globalThis.fetch).toHaveBeenCalledWith('/accounts/register.json', jasmine.objectContaining({
        method: 'POST',
        credentials: 'same-origin',
        body: JSON.stringify({ username: 'foo' }),
      }));
    });

    it('resolves with the parsed JSON body on success', async () => {
      globalThis.fetch = fetchSequence([{ ok: true, status: 200, json: { id: 1, username: 'foo' } }]);

      const data = await ApiClient.postJson('/accounts/register.json', { username: 'foo' });

      expect(data).toEqual({ id: 1, username: 'foo' });
    });

    it('throws an ApiError with the status, message and code on a non-401 failure', async () => {
      globalThis.fetch = fetchSequence([{
        ok: false, status: 409, json: errorBody(409, 'USERNAME_TAKEN', 'username is not available'),
      }]);

      await expectAsync(ApiClient.postJson('/accounts/register.json', {}))
        .toBeRejectedWith(jasmine.objectContaining(
          { status: 409, message: 'username is not available', code: 'USERNAME_TAKEN', details: undefined },
        ));
    });

    it('carries the validation details onto the ApiError', async () => {
      const details = ['username must be a string', 'email must be an email'];

      globalThis.fetch = fetchSequence([{
        ok: false, status: 400, json: errorBody(400, 'VALIDATION_FAILED', details.join('; '), details),
      }]);

      await expectAsync(ApiClient.postJson('/accounts/register.json', {}))
        .toBeRejectedWith(jasmine.objectContaining(
          { status: 400, message: details.join('; '), code: 'VALIDATION_FAILED', details },
        ));
    });

    it('gives the unavailable message when a 502 error body is empty', async () => {
      globalThis.fetch = fetchSequence([{ ok: false, status: 502, statusText: 'Bad Gateway' }]);

      await expectAsync(ApiClient.postJson('/accounts/register.json', {}))
        .toBeRejectedWith(jasmine.objectContaining(
          { status: 502, message: UNAVAILABLE, code: undefined, details: undefined },
        ));
    });

    it('gives the unavailable message when a 502 error body is not JSON', async () => {
      globalThis.fetch = jasmine.createSpy('fetch').and.returnValue(Promise.resolve({
        ok: false, status: 502, statusText: 'Bad Gateway', text: () => Promise.resolve('<html>Bad Gateway</html>'),
      }));

      await expectAsync(ApiClient.postJson('/accounts/register.json', {}))
        .toBeRejectedWith(jasmine.objectContaining({ status: 502, message: UNAVAILABLE }));
    });

    it('falls back to a generic message when there is neither an error message nor a status text', async () => {
      globalThis.fetch = fetchSequence([{ ok: false, status: 500, json: { statusCode: 500 } }]);

      await expectAsync(ApiClient.postJson('/accounts/register.json', {}))
        .toBeRejectedWith(jasmine.objectContaining({ status: 500, message: 'Request failed' }));
    });

    describe('on a 429', () => {
      const cooldownBody = errorBody(429, 'INTEGRATION_TEST_COOLDOWN', 'Too soon');

      it('carries the Retry-After seconds onto the ApiError', async () => {
        globalThis.fetch = fetchSequence([{
          ok: false, status: 429, json: cooldownBody, headers: { 'Retry-After': '30' },
        }]);

        await expectAsync(ApiClient.postJson('/integrations/abc/test.json', {}))
          .toBeRejectedWith(jasmine.objectContaining(
            { status: 429, code: 'INTEGRATION_TEST_COOLDOWN', retryAfter: 30 },
          ));
      });

      describe('retryAfterSeconds', () => {
        const withBody = (seconds) => {
          const body = errorBody(429, 'X', 'Too soon');

          body.error.retryAfterSeconds = seconds;
          return body;
        };

        it('prefers the body value over the header', async () => {
          globalThis.fetch = fetchSequence([{
            ok: false, status: 429, json: withBody(120), headers: { 'Retry-After': '30' },
          }]);

          await expectAsync(ApiClient.postJson('/x.json', {}))
            .toBeRejectedWith(jasmine.objectContaining({ retryAfter: 30, retryAfterSeconds: 120 }));
        });

        it('falls back to the header when the body has none', async () => {
          globalThis.fetch = fetchSequence([{
            ok: false, status: 429, json: cooldownBody, headers: { 'Retry-After': '30' },
          }]);

          await expectAsync(ApiClient.postJson('/x.json', {}))
            .toBeRejectedWith(jasmine.objectContaining({ retryAfterSeconds: 30 }));
        });

        [-1, 1.5, '10'].forEach((value) => {
          it(`ignores an invalid body value (${value})`, async () => {
            globalThis.fetch = fetchSequence([{ ok: false, status: 429, json: withBody(value) }]);

            await expectAsync(ApiClient.postJson('/x.json', {}))
              .toBeRejectedWith(jasmine.objectContaining({ retryAfterSeconds: undefined }));
          });
        });
      });

      it('accepts a zero Retry-After', async () => {
        globalThis.fetch = fetchSequence([{
          ok: false, status: 429, json: cooldownBody, headers: { 'Retry-After': '0' },
        }]);

        await expectAsync(ApiClient.postJson('/integrations/abc/test.json', {}))
          .toBeRejectedWith(jasmine.objectContaining({ retryAfter: 0 }));
      });

      it('leaves retryAfter undefined without a Retry-After header', async () => {
        globalThis.fetch = fetchSequence([{ ok: false, status: 429, json: cooldownBody }]);

        await expectAsync(ApiClient.postJson('/integrations/abc/test.json', {}))
          .toBeRejectedWith(jasmine.objectContaining({ status: 429, retryAfter: undefined }));
      });

      ['soon', '-5', '1.5', 'Wed, 21 Oct 2026 07:28:00 GMT'].forEach((value) => {
        it(`leaves retryAfter undefined for an invalid Retry-After (${value})`, async () => {
          globalThis.fetch = fetchSequence([{
            ok: false, status: 429, json: cooldownBody, headers: { 'Retry-After': value },
          }]);

          await expectAsync(ApiClient.postJson('/integrations/abc/test.json', {}))
            .toBeRejectedWith(jasmine.objectContaining({ status: 429, retryAfter: undefined }));
        });
      });
    });

    it('throws instances of ApiError', async () => {
      globalThis.fetch = fetchSequence([{ ok: false, status: 400, json: errorBody(400, 'BAD_REQUEST', 'bad request') }]);

      try {
        await ApiClient.postJson('/accounts/register.json', {});
        fail('expected postJson to throw');
      } catch (error) {
        expect(error instanceof ApiError).toBe(true);
      }
    });
  });

  describe('.deleteJson', () => {
    it('deletes a JSON body with same-origin credentials', async () => {
      globalThis.fetch = fetchSequence([{ ok: true, status: 204 }]);

      await ApiClient.deleteJson('/auth/logoff.json', {});

      expect(globalThis.fetch).toHaveBeenCalledWith('/auth/logoff.json', jasmine.objectContaining({
        method: 'DELETE',
        credentials: 'same-origin',
        body: JSON.stringify({}),
      }));
    });

    it('resolves without throwing on a 204 response with a truly empty body, the way a ' +
      'real `fetch` behaves for DELETE /auth/logoff.json', async () => {
      globalThis.fetch = fetchSequence([{ ok: true, status: 204 }]);

      const data = await ApiClient.deleteJson('/auth/logoff.json', {});

      expect(data).toEqual({});
    });
  });

  describe('.patchJson', () => {
    it('patches a JSON body with same-origin credentials', async () => {
      globalThis.fetch = fetchSequence([{ ok: true, status: 200, json: { username: 'foo' } }]);

      await ApiClient.patchJson('/auth/account.json', { currentPassword: 'secret' });

      expect(globalThis.fetch).toHaveBeenCalledWith('/auth/account.json', jasmine.objectContaining({
        method: 'PATCH',
        credentials: 'same-origin',
        body: JSON.stringify({ currentPassword: 'secret' }),
      }));
    });

    it('resolves with the parsed JSON body on success', async () => {
      globalThis.fetch = fetchSequence([{ ok: true, status: 200, json: { username: 'foo', email: 'foo@example.com' } }]);

      const data = await ApiClient.patchJson('/auth/account.json', { currentPassword: 'secret' });

      expect(data).toEqual({ username: 'foo', email: 'foo@example.com' });
    });

    it('throws an ApiError with the status and message on a non-401 failure', async () => {
      globalThis.fetch = fetchSequence([{
        ok: false, status: 400, json: errorBody(400, 'BAD_REQUEST', 'Invalid current password'),
      }]);

      await expectAsync(ApiClient.patchJson('/auth/account.json', { currentPassword: 'wrong' }))
        .toBeRejectedWith(jasmine.objectContaining(
          { status: 400, message: 'Invalid current password' },
        ));
    });
  });

  describe('401 handling', () => {
    it('refreshes the access token and retries the original request on success', async () => {
      stubRefreshFlow([
        { ok: false, status: 401, json: errorBody(401, 'UNAUTHORIZED', 'Unauthorized') },
        { ok: true, status: 200, json: { user: { id: 1 } } },
        { ok: true, status: 200, json: { id: 1, username: 'foo' } },
      ]);

      const data = await ApiClient.postJson('/accounts/register.json', { username: 'foo' });

      expect(data).toEqual({ id: 1, username: 'foo' });
      expect(globalThis.fetch).toHaveBeenCalledTimes(3);
      expect(globalThis.fetch.calls.argsFor(1)[0]).toBe('/auth/refresh.json');
      expect(globalThis.fetch.calls.argsFor(1)[1].body).toBe(JSON.stringify({}));
      expect(globalThis.window.location.hash).toBe('');
      expect(LoginModalEvents.open).not.toHaveBeenCalled();
    });

    it('treats a failed refresh as a session expiry: opens the login modal', async () => {
      stubRefreshFlow([
        { ok: false, status: 401, json: errorBody(401, 'UNAUTHORIZED', 'Unauthorized') },
        { ok: false, status: 401, json: errorBody(401, 'UNAUTHORIZED', 'invalid refresh token') },
      ]);

      const data = await ApiClient.postJson('/accounts/register.json', { username: 'foo' });

      expect(data).toBeUndefined();
      expect(globalThis.fetch).toHaveBeenCalledTimes(2);
      expectSessionExpired();
    });

    it('treats a missing logged_in hint cookie as a session expiry, without a refresh call', async () => {
      stubRefreshFlow([
        { ok: false, status: 401, json: errorBody(401, 'UNAUTHORIZED', 'Unauthorized') },
      ], { loggedIn: false });

      const data = await ApiClient.postJson('/accounts/register.json', { username: 'foo' });

      expect(data).toBeUndefined();
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
      expectSessionExpired();
    });

    it('does not attempt a second refresh when the retried request also returns 401', async () => {
      stubRefreshFlow([
        { ok: false, status: 401, json: errorBody(401, 'UNAUTHORIZED', 'Unauthorized') },
        { ok: true, status: 200, json: { user: { id: 1 } } },
        { ok: false, status: 401, json: errorBody(401, 'UNAUTHORIZED', 'Unauthorized') },
      ]);

      const data = await ApiClient.postJson('/accounts/register.json', { username: 'foo' });

      expect(data).toBeUndefined();
      expect(globalThis.fetch).toHaveBeenCalledTimes(3);
      expectSessionExpired();
    });
  });
});

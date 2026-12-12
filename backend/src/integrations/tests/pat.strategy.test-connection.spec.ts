import { GithubClientError } from '../github-client.service.js';
import { Secret } from '../secret.js';
import { githubUserResponse } from './support/fake-github-client.js';
import { CLASSIC, FINE, usePatStrategy, view } from './support/pat-strategy-harness.js';
import type { PatStrategyHarness } from './support/pat-strategy-harness.js';
import { PAT_REASON_BAD_CREDENTIALS } from '../types/pat/pat.strategy.js';

describe('PatStrategy', () => {
  let h: PatStrategyHarness;

  usePatStrategy((x) => { h = x; }, () => h);

  describe('test', () => {
    it('answers active with refreshed data for a classic token with repo', async () => {
      h.github.respondWith(githubUserResponse({ login: 'hubot', tokenExpiration: '2030-01-01 00:00:00 UTC' }));

      expect(await h.strategy.test(new Secret({ token: CLASSIC }), view())).toEqual({
        kind: 'active',
        githubLogin: 'hubot',
        expiresAt: new Date('2030-01-01T00:00:00.000Z'),
        metadata: { tokenKind: 'classic', scopes: ['read:org', 'repo'], permissionsVerified: true },
      });
    });

    it('answers active for a fine-grained token', async () => {
      h.github.respondWith(githubUserResponse({ oauthScopes: null }));

      expect(await h.strategy.test(new Secret({ token: FINE }), view())).toMatchObject({ kind: 'active' });
    });

    it('answers invalid + insufficient_permissions for a classic token that lost repo', async () => {
      h.github.respondWith(githubUserResponse({ oauthScopes: 'public_repo' }));

      expect(await h.strategy.test(new Secret({ token: CLASSIC }), view()))
        .toEqual({ kind: 'invalid', reason: 'insufficient_permissions' });
    });

    it('answers expired for a 401 with a past expiresAt', async () => {
      h.github.respondWith(githubUserResponse({ status: 401, login: null }));

      expect(await h.strategy.test(new Secret({ token: CLASSIC }), view({ expiresAt: new Date('2000-01-01') })))
        .toEqual({ kind: 'expired' });
    });

    it.each([
      ['a future', new Date('2999-01-01')],
      ['a null', null],
    ])('answers invalid + bad_credentials for a 401 with %s expiresAt', async (_label, expiresAt) => {
      h.github.respondWith(githubUserResponse({ status: 401, login: null }));

      expect(await h.strategy.test(new Secret({ token: CLASSIC }), view({ expiresAt })))
        .toEqual({ kind: 'invalid', reason: PAT_REASON_BAD_CREDENTIALS });
    });

    it('answers transient rate_limited with the retry delay', async () => {
      h.github.respondWith(githubUserResponse({ status: 429, login: null, retryAfter: 30 }));

      expect(await h.strategy.test(new Secret({ token: CLASSIC }), view()))
        .toEqual({ kind: 'transient', error: 'rate_limited', retryAfterSeconds: 30 });
    });

    it.each([
      ['a 5xx', githubUserResponse({ status: 500, login: null })],
      ['an unexpected status', githubUserResponse({ status: 418, login: null })],
      ['a network error', new GithubClientError('network_error')],
      ['a timeout', new GithubClientError('timeout')],
    ])('answers transient unavailable for %s', async (_label, answer) => {
      h.github.respondWith(answer);

      expect(await h.strategy.test(new Secret({ token: CLASSIC }), view()))
        .toEqual({ kind: 'transient', error: 'unavailable' });
    });
  });
});

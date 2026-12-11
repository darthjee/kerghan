import { GithubClientError } from '../github-client.service.js';
import { Secret } from '../secret.js';
import {
  CANARY_OAUTH_TOKEN,
  githubUserResponse,
} from './support/fake-github-client.js';
import {
  buildStrategy,
  CLIENT_ID,
  OTHER_CLIENT_ID,
  StrategyHarness,
  useOauthAppStrategy,
  view,
} from './support/oauth-app-strategy-harness.js';
import { OAUTH_APP_REASON_REVOKED } from '../types/oauth-app/oauth-app.strategy.js';

describe('OauthAppStrategy', () => {
  let built: StrategyHarness;

  useOauthAppStrategy((h) => {
    built = h;
  }, () => built);

  describe('test', () => {
    const stored = new Secret({ token: CANARY_OAUTH_TOKEN });

    it('answers active with refreshed login and metadata, keeping the stored client id', async () => {
      built.github.respondWith(githubUserResponse({ login: 'hubot', oauthScopes: 'repo,gist' }));

      expect(await built.strategy.test(stored, view({ scopes: ['repo'], clientId: OTHER_CLIENT_ID }))).toEqual({
        kind: 'active',
        githubLogin: 'hubot',
        expiresAt: null,
        metadata: { scopes: ['gist', 'repo'], clientId: OTHER_CLIENT_ID },
      });
      expect(built.github.calls[0].reveal()).toBe(CANARY_OAUTH_TOKEN);
    });

    it('answers invalid + insufficient_permissions without repo', async () => {
      built.github.respondWith(githubUserResponse({ oauthScopes: 'gist' }));

      expect(await built.strategy.test(stored, view())).toEqual({ kind: 'invalid', reason: 'insufficient_permissions' });
    });

    it('answers invalid + revoked on a 401', async () => {
      built.github.respondWith(githubUserResponse({ status: 401, login: null }));

      expect(await built.strategy.test(stored, view())).toEqual({ kind: 'invalid', reason: OAUTH_APP_REASON_REVOKED });
    });

    it('answers a transient rate limit', async () => {
      built.github.respondWith(githubUserResponse({ status: 403, login: null, rateLimitRemaining: 0, retryAfter: 9 }));

      expect(await built.strategy.test(stored, view())).toEqual({ kind: 'transient', error: 'rate_limited', retryAfterSeconds: 9 });
    });

    it.each([
      ['a 5xx', githubUserResponse({ status: 500, login: null })],
      ['a network error', new GithubClientError('network_error')],
      ['an unexpected status', githubUserResponse({ status: 418, login: null })],
    ])('answers transient unavailable on %s', async (_label, answer) => {
      built.github.respondWith(answer);

      expect(await built.strategy.test(stored, view())).toEqual({ kind: 'transient', error: 'unavailable' });
    });

    it('works while the type is disabled', async () => {
      const disabled = buildStrategy({ enabled: false });
      disabled.github.respondWith(githubUserResponse({ oauthScopes: 'repo' }));

      expect(await disabled.strategy.test(stored, view())).toMatchObject({
        kind: 'active',
        metadata: { scopes: ['repo'], clientId: CLIENT_ID },
      });
    });
  });
});

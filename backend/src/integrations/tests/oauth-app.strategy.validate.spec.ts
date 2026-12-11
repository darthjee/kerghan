import { inspect } from 'node:util';
import { GithubClientError } from '../github-client.service.js';
import {
  CredentialInvalidError,
  GithubRateLimitedError,
  GithubUnavailableError,
  InsufficientPermissionsError,
} from '../integration-errors.js';
import { Secret } from '../secret.js';
import {
  CANARY_OAUTH_TOKEN,
  githubUserResponse,
  oauthExchangeResponse,
} from './support/fake-github-client.js';
import { rejection } from './support/github-app-flow-helpers.js';
import {
  buildStrategy,
  CANARY_CLIENT_SECRET,
  CANARY_CODE,
  CANARY_VERIFIER,
  CLIENT_ID,
  codePayload,
  ENABLED,
  StrategyHarness,
  useOauthAppStrategy,
} from './support/oauth-app-strategy-harness.js';

describe('OauthAppStrategy', () => {
  let built: StrategyHarness;

  useOauthAppStrategy((h) => {
    built = h;
  }, () => built);

  describe('validate', () => {
    it('exchanges the code with the verifier and builds the stored credential', async () => {
      built.github.respondWith(githubUserResponse({ oauthScopes: 'repo, read:org, repo' }));

      const validated = await built.strategy.validate(codePayload());

      const [exchange] = built.github.exchangeCalls;
      expect(exchange.clientId).toBe(CLIENT_ID);
      expect(exchange.clientSecret.reveal()).toBe(CANARY_CLIENT_SECRET);
      expect(exchange.code.reveal()).toBe(CANARY_CODE);
      expect(exchange.codeVerifier?.reveal()).toBe(CANARY_VERIFIER);
      expect(exchange.redirectUri).toBe(ENABLED.enabled && ENABLED.callbackUrl);
      expect(built.github.calls[0].reveal()).toBe(CANARY_OAUTH_TOKEN);
      expect(validated.secret.reveal()).toEqual({ token: CANARY_OAUTH_TOKEN });
      expect(validated).toMatchObject({
        githubLogin: 'octocat',
        expiresAt: null,
        metadata: { scopes: ['read:org', 'repo'], clientId: CLIENT_ID },
      });
      expect(JSON.stringify(validated.metadata)).not.toContain('CANARYcanary');
      expect(built.github.revokeCalls).toHaveLength(0);
    });

    it('maps bad_verification_code to a counted invalid credential, with no further call', async () => {
      built.github.exchangeRespondWith(oauthExchangeResponse({ accessToken: null, error: 'bad_verification_code' }));

      const error = await rejection(built.strategy.validate(codePayload()));

      expect(error).toBeInstanceOf(CredentialInvalidError);
      expect(built.github.callCount).toBe(0);
      expect(built.logger.error).not.toHaveBeenCalled();
    });

    it.each([
      ['another exchange error', oauthExchangeResponse({ accessToken: null, error: 'incorrect_client_credentials' }), 'incorrect_client_credentials'],
      ['a 200 without a token', oauthExchangeResponse({ accessToken: null }), 'missing_access_token'],
    ])('maps %s to an uncounted unavailable error, logging the code only', async (_label, answer, code) => {
      built.github.exchangeRespondWith(answer);

      const error = await rejection(built.strategy.validate(codePayload()));

      expect(error).toBeInstanceOf(GithubUnavailableError);
      expect(built.logger.error).toHaveBeenCalledWith('oauth app code exchange failed', { type: 'oauth_app', githubError: code });
    });

    it('revokes a token that does not start with gho_', async () => {
      built.github.exchangeRespondWith(oauthExchangeResponse({ accessToken: new Secret('ghu_CANARYcanaryWRONG') }));

      expect(await rejection(built.strategy.validate(codePayload()))).toBeInstanceOf(GithubUnavailableError);
      expect(built.github.revokedTokens).toEqual(['ghu_CANARYcanaryWRONG']);
    });

    it.each([
      ['a 429 with retry-after', { status: 429, retryAfter: 42 }, 42],
      ['a 403 with no remaining calls', { status: 403, rateLimitRemaining: 0 }, undefined],
    ])('maps an exchange rate limit (%s)', async (_label, overrides, retryAfter) => {
      built.github.exchangeRespondWith(oauthExchangeResponse({ accessToken: null, ...overrides }));

      const error = await rejection<GithubRateLimitedError>(built.strategy.validate(codePayload()));

      expect(error).toBeInstanceOf(GithubRateLimitedError);
      expect(error.retryAfterSeconds).toBe(retryAfter);
    });

    it.each([
      ['a 5xx', oauthExchangeResponse({ status: 502, accessToken: null })],
      ['a network error', new GithubClientError('network_error')],
      ['a timeout', new GithubClientError('timeout')],
    ])('maps an exchange %s to unavailable', async (_label, answer) => {
      built.github.exchangeRespondWith(answer);

      expect(await rejection(built.strategy.validate(codePayload()))).toBeInstanceOf(GithubUnavailableError);
      expect(built.github.callCount).toBe(0);
    });

    it('rethrows an unexpected exchange failure as is', async () => {
      built.github.exchangeRespondWith(new TypeError('boom'));

      expect(await rejection(built.strategy.validate(codePayload()))).toBeInstanceOf(TypeError);
    });

    it.each([
      ['a 401', githubUserResponse({ status: 401, login: null }), CredentialInvalidError],
      ['no repo scope', githubUserResponse({ oauthScopes: 'read:org' }), InsufficientPermissionsError],
      ['a rate limit', githubUserResponse({ status: 429, login: null, retryAfter: 5 }), GithubRateLimitedError],
      ['a 5xx', githubUserResponse({ status: 503, login: null }), GithubUnavailableError],
      ['a 200 without a login', githubUserResponse({ login: null }), GithubUnavailableError],
      ['a network error', new GithubClientError('network_error'), GithubUnavailableError],
    ])('maps GET /user %s and revokes the new token', async (_label, answer, errorClass) => {
      built.github.respondWith(answer);

      const error = await rejection(built.strategy.validate(codePayload()));

      expect(error).toBeInstanceOf(errorClass);
      expect(built.github.revokedTokens).toEqual([CANARY_OAUTH_TOKEN]);
      expect(built.github.revokeCalls[0].clientId).toBe(CLIENT_ID);
      expect(inspect(error, { depth: 10 })).not.toContain('CANARYcanary');
    });

    it('still throws the validation error when revoking the new token fails', async () => {
      built.github.respondWith(githubUserResponse({ oauthScopes: '' }));
      built.github.revokeRespondWith(new GithubClientError('timeout'));

      expect(await rejection(built.strategy.validate(codePayload()))).toBeInstanceOf(InsufficientPermissionsError);
      expect(built.logger.warn).toHaveBeenCalledWith('oauth app token revocation failed', { type: 'oauth_app', reason: 'timeout' });
    });

    it('fails as unavailable while disabled, without calling GitHub', async () => {
      const disabled = buildStrategy({ enabled: false });

      expect(await rejection(disabled.strategy.validate(codePayload()))).toBeInstanceOf(GithubUnavailableError);
      expect(disabled.github.totalCallCount).toBe(0);
    });
  });
});

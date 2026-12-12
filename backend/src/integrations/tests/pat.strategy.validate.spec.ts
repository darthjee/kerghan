import { GithubClientError } from '../github-client.service.js';
import {
  CredentialInvalidError,
  GithubRateLimitedError,
  GithubUnavailableError,
  InsufficientPermissionsError,
} from '../integration-errors.js';
import { Secret } from '../secret.js';
import type { ValidatedCredential } from '../types/integration-type-strategy.js';
import { githubUserResponse } from './support/fake-github-client.js';
import { CLASSIC, FINE, expectNoCanary, thrown, usePatStrategy } from './support/pat-strategy-harness.js';
import type { PatStrategyHarness } from './support/pat-strategy-harness.js';
import { parseExpiration } from '../types/pat/pat-metadata.js';

describe('PatStrategy', () => {
  let h: PatStrategyHarness;

  usePatStrategy((x) => { h = x; }, () => h);

  describe('validate', () => {
    it('accepts a classic token with repo, with its parsed scopes', async () => {
      h.github.respondWith(githubUserResponse({ oauthScopes: 'read:org, repo,repo , ,gist' }));

      const result = await h.strategy.validate(new Secret({ token: CLASSIC }));

      expect(result.githubLogin).toBe('octocat');
      expect(result.expiresAt).toBeNull();
      expect(result.metadata).toEqual({
        tokenKind: 'classic',
        scopes: ['gist', 'read:org', 'repo'],
        permissionsVerified: true,
      });
      expect(result.secret.reveal()).toEqual({ token: CLASSIC });
      expect(h.github.callCount).toBe(1);
      expect(h.github.calls[0].reveal()).toBe(CLASSIC);
      expectNoCanary(result.metadata);
    });

    it.each([
      ['public_repo only', 'public_repo'],
      ['an empty header', ''],
      ['no header', null],
    ])('rejects a classic token with %s as insufficient permissions', async (_label, oauthScopes) => {
      h.github.respondWith(githubUserResponse({ oauthScopes }));

      const error = await thrown(h.strategy.validate(new Secret({ token: CLASSIC })));

      expect(error).toBeInstanceOf(InsufficientPermissionsError);
      expect((error as InsufficientPermissionsError).countsTowardCoolOff).toBe(true);
      expectNoCanary(error);
    });

    it('accepts a fine-grained token with unverified permissions, whatever the headers', async () => {
      h.github.respondWith(githubUserResponse({ oauthScopes: 'public_repo' }));

      const result = await h.strategy.validate(new Secret({ token: FINE }));

      expect(result.metadata).toEqual({ tokenKind: 'fine_grained', scopes: null, permissionsVerified: false });
    });

    it('rejects a 401 as an invalid credential', async () => {
      h.github.respondWith(githubUserResponse({ status: 401, login: null }));

      const error = await thrown(h.strategy.validate(new Secret({ token: CLASSIC })));

      expect(error).toBeInstanceOf(CredentialInvalidError);
      expect((error as CredentialInvalidError).countsTowardCoolOff).toBe(true);
      expectNoCanary(error);
    });

    it.each([
      ['a 403 with remaining 0 and a reset', 403, { rateLimitRemaining: 0, rateLimitReset: 1000 }, 100],
      ['a 429 with retry-after', 429, { retryAfter: 60 }, 60],
      ['a 403 with retry-after and a reset', 403, { retryAfter: 7, rateLimitReset: 5000 }, 7],
      ['a 429 with remaining 0 and no reset', 429, { rateLimitRemaining: 0 }, undefined],
      ['a 403 with a reset in the past', 403, { rateLimitRemaining: 0, rateLimitReset: 1 }, 0],
    ])('maps %s to a rate limit', async (_label, status, headers, retryAfterSeconds) => {
      jest.spyOn(Date, 'now').mockReturnValue(900_000);
      h.github.respondWith(githubUserResponse({ status, login: null, rateLimitRemaining: 10, ...headers }));

      const error = await thrown(h.strategy.validate(new Secret({ token: CLASSIC })));

      expect(error).toBeInstanceOf(GithubRateLimitedError);
      expect((error as GithubRateLimitedError).retryAfterSeconds).toBe(retryAfterSeconds);
      expect((error as GithubRateLimitedError).countsTowardCoolOff).toBe(false);
      jest.restoreAllMocks();
    });

    it.each([
      ['a 5xx', githubUserResponse({ status: 502, login: null })],
      ['a 403 without rate-limit headers', githubUserResponse({ status: 403, login: null })],
      ['an unexpected status', githubUserResponse({ status: 404, login: null })],
      ['a 200 without login', githubUserResponse({ login: null })],
      ['a network error', new GithubClientError('network_error')],
      ['a timeout', new GithubClientError('timeout')],
    ])('maps %s to unavailable', async (_label, answer) => {
      h.github.respondWith(answer);

      const error = await thrown(h.strategy.validate(new Secret({ token: CLASSIC })));

      expect(error).toBeInstanceOf(GithubUnavailableError);
      expect((error as GithubUnavailableError).countsTowardCoolOff).toBe(false);
    });

    it('lets an unexpected (non-client) error through', async () => {
      h.github.respondWith(new Error('boom'));

      await expect(h.strategy.validate(new Secret({ token: CLASSIC }))).rejects.toThrow('boom');
    });
  });

  describe('expiry', () => {
    async function expiresAtFor(tokenExpiration: string | null): Promise<Date | null> {
      h.github.respondWith(githubUserResponse({ tokenExpiration }));
      const result: ValidatedCredential = await h.strategy.validate(new Secret({ token: CLASSIC }));
      return result.expiresAt;
    }

    it('parses the UTC form', async () => {
      expect((await expiresAtFor('2026-11-01 00:00:00 UTC'))?.toISOString()).toBe('2026-11-01T00:00:00.000Z');
    });

    it('parses the numeric-offset form into UTC', async () => {
      expect((await expiresAtFor('2026-11-01 00:00:00 -0800'))?.toISOString()).toBe('2026-11-01T08:00:00.000Z');
    });

    it('answers null when the header is absent', async () => {
      expect(await expiresAtFor(null)).toBeNull();
      expect(h.logger.warn).not.toHaveBeenCalled();
    });

    it('answers null and warns with safe fields when unparseable', async () => {
      expect(await expiresAtFor('next tuesday')).toBeNull();
      expect(h.logger.warn).toHaveBeenCalledWith('unparseable GitHub token expiration header', {
        type: 'pat',
        githubLogin: 'octocat',
      });
    });

    it('treats an impossible date as unparseable', () => {
      expect(parseExpiration('2026-13-45 99:00:00 UTC')).toBeUndefined();
      expect(parseExpiration('  ')).toBeNull();
    });
  });
});

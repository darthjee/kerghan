import { QueryFailedError } from 'typeorm';
import { GithubClientError } from '../github-client.service.js';
import { githubUserResponse } from './support/fake-github-client.js';
import { IntegrationsHarness } from './support/integrations-harness.js';
import {
  envelope,
  expectNoCanary,
  httpError,
  USER,
  useIntegrationsServiceHarness,
} from './support/integrations-service-spec.js';

describe('IntegrationsService (create failures)', () => {
  const currentHarness = useIntegrationsServiceHarness();
  let harness: IntegrationsHarness;

  beforeEach(() => {
    harness = currentHarness();
  });

  it.each([
    ['a 401', githubUserResponse({ status: 401, login: null }), 422, 'INTEGRATION_CREDENTIAL_INVALID', 1],
    ['a classic token without repo', githubUserResponse({ oauthScopes: 'public_repo' }), 422, 'INTEGRATION_INSUFFICIENT_PERMISSIONS', 1],
    ['a 5xx', githubUserResponse({ status: 500, login: null }), 502, 'GITHUB_UNAVAILABLE', 0],
    ['a 200 with a login too long to store', githubUserResponse({ login: 'a'.repeat(256) }), 502, 'GITHUB_UNAVAILABLE', 0],
    ['a network error', new GithubClientError('network_error'), 502, 'GITHUB_UNAVAILABLE', 0],
    ['a rate limit', githubUserResponse({ status: 429, login: null, retryAfter: 12 }), 503, 'GITHUB_RATE_LIMITED', 0],
  ])('rejects %s, stores nothing and counts it only when counted', async (_label, answer, status, code, counted) => {
    harness.github.respondWith(answer);

    const error = await httpError(harness.service.create(USER, envelope()));

    expect(error.status).toBe(status);
    expect(error.body.code).toBe(code);
    expectNoCanary(error.body);
    expect(harness.repo.rows).toHaveLength(0);
    expect(harness.guard.state.get(USER)?.failedAttempts ?? 0).toBe(counted);
  });

  it('attaches the retry delay to a GitHub rate limit', async () => {
    harness.github.respondWith(githubUserResponse({ status: 429, login: null, retryAfter: 12 }));

    expect((await httpError(harness.service.create(USER, envelope()))).body.retryAfterSeconds).toBe(12);
  });

  it('trips the cool-off after 5 counted failures and resets it on success', async () => {
    harness.github.respondByDefault(githubUserResponse({ status: 401, login: null }));

    for (let index = 0; index < 5; index += 1) {
      expect((await httpError(harness.service.create(USER, envelope()))).status).toBe(422);
    }

    expect((await httpError(harness.service.create(USER, envelope()))).status).toBe(423);
    expect(harness.github.callCount).toBe(5);

    harness.guard.state.set(USER, { failedAttempts: 3, lockedUntil: null });
    harness.github.respondByDefault(githubUserResponse());
    await harness.service.create(USER, envelope());

    expect(harness.guard.state.get(USER)).toEqual({ failedAttempts: 0, lockedUntil: null });
  });

  it('counts concurrent failed creates', async () => {
    harness.github.respondByDefault(githubUserResponse({ status: 401, login: null }));

    await Promise.allSettled([1, 2, 3].map(() => harness.service.create(USER, envelope())));

    expect(harness.guard.state.get(USER)?.failedAttempts).toBe(3);
  });

  it('lets an unexpected (non-domain) validation error through, without counting it', async () => {
    harness.github.respondWith(new Error('boom'));

    await expect(harness.service.create(USER, envelope())).rejects.toThrow('boom');
    expect(harness.guard.state.get(USER)?.failedAttempts ?? 0).toBe(0);
  });

  it('makes at most max-attempts GitHub calls for a burst of parallel bad creates', async () => {
    harness.github.respondByDefault(githubUserResponse({ status: 401, login: null }));

    const results = await Promise.all(
      Array.from({ length: 12 }, (_value, index) => httpError(
        harness.service.create(USER, envelope({ label: `Burst ${index}` })),
      )),
    );

    expect(harness.github.callCount).toBe(5);
    expect(results.filter(({ status }) => status === 422)).toHaveLength(5);
    expect(results.filter(({ status }) => status === 423)).toHaveLength(7);
    results.filter(({ status }) => status === 423).forEach(({ body }) => {
      expect(body.code).toBe('INTEGRATION_CREDENTIAL_LOCKED');
    });
    expect(harness.guard.state.get(USER)?.failedAttempts).toBe(5);
    expect(await harness.guard.isLockedOut(USER)).toBe(true);
    expect(harness.repo.rows).toHaveLength(0);
  });

  it('gives the reservation of a transient failure back, so it never trips the cool-off', async () => {
    harness.guard.state.set(USER, { failedAttempts: 4, lockedUntil: null });
    harness.github.respondWith(githubUserResponse({ status: 500, login: null }));

    expect((await httpError(harness.service.create(USER, envelope()))).status).toBe(502);
    expect(harness.guard.state.get(USER)).toEqual({ failedAttempts: 4, lockedUntil: null });
    expect(await harness.service.create(USER, envelope())).toMatchObject({ status: 'active' });
  });

  it('allows one more attempt after an expired cool-off and re-locks on its failure', async () => {
    harness.guard.state.set(USER, { failedAttempts: 5, lockedUntil: new Date(Date.now() - 1000) });
    harness.github.respondByDefault(githubUserResponse({ status: 401, login: null }));

    expect((await httpError(harness.service.create(USER, envelope()))).status).toBe(422);
    expect((await httpError(harness.service.create(USER, envelope()))).status).toBe(423);
    expect(harness.github.callCount).toBe(1);
  });

  it.each([
    ['another database error', new QueryFailedError('INSERT', [], Object.assign(new Error('x'), { code: 'ER_LOCK' }))],
    ['a database error without a driver code', new QueryFailedError('INSERT', [], new Error('y'))],
    ['a non-database error', new Error('disk full')],
  ])('rethrows %s on insert', async (_label, failure) => {
    harness.repo.save = async () => {
      throw failure;
    };

    await expect(harness.service.create(USER, envelope())).rejects.toBe(failure);
  });
});

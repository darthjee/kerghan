import { githubUserResponse } from './support/fake-github-client.js';
import { CANARY_CLASSIC, CANARY_FINE, IntegrationsHarness } from './support/integrations-harness.js';
import {
  envelope,
  expectNoCanary,
  httpError,
  USER,
  useIntegrationsServiceHarness,
} from './support/integrations-service-spec.js';

describe('IntegrationsService (replace credential)', () => {
  const currentHarness = useIntegrationsServiceHarness();
  let harness: IntegrationsHarness;
  let uuid: string;

  beforeEach(async () => {
    harness = currentHarness();
    uuid = (await harness.service.create(USER, envelope())).id;
    const [row] = harness.repo.rows;
    Object.assign(row, { status: 'invalid', statusReason: 'bad_credentials', lastTestResult: 'rejected' });
    harness.github.reset();
  });

  it('re-encrypts with a fresh IV and refreshes identity, hint, metadata, status and test fields', async () => {
    const before = { ...harness.repo.rows[0] };
    harness.github.respondWith(githubUserResponse({ login: 'hubot', oauthScopes: null }));

    const response = await harness.service.replaceCredential(USER, uuid, { credential: { token: CANARY_FINE } });

    expect(response).toMatchObject({
      id: uuid,
      status: 'active',
      statusReason: null,
      githubLogin: 'hubot',
      secretHint: 'github_pat_…c3d4',
      metadata: { tokenKind: 'fine_grained', scopes: null, permissionsVerified: false },
      lastTestResult: 'success',
    });
    const [row] = harness.repo.rows;
    expect(row.secretIv.equals(before.secretIv)).toBe(false);
    expect(row.lastTestedAt).toBeInstanceOf(Date);
    expectNoCanary(response);
  });

  it.each([
    ['a rejection', githubUserResponse({ status: 401, login: null }), 422],
    ['a transient failure', githubUserResponse({ status: 503, login: null }), 502],
  ])('leaves the secret, metadata and status unchanged on %s', async (_label, answer, status) => {
    const before = { ...harness.repo.rows[0] };
    harness.github.respondWith(answer);

    expect((await httpError(
      harness.service.replaceCredential(USER, uuid, { credential: { token: CANARY_FINE } }),
    )).status).toBe(status);

    expect(harness.repo.rows[0]).toEqual(before);
  });

  it('answers 404 for a foreign uuid before validating the payload or the cool-off', async () => {
    harness.guard.state.set(8, { failedAttempts: 5, lockedUntil: new Date(Date.now() + 60000) });

    const { status } = await httpError(harness.service.replaceCredential(8, uuid, { credential: { bogus: 1 } }));

    expect(status).toBe(404);
    expect(harness.github.callCount).toBe(0);
  });

  it('answers 423 while locked out, without a GitHub call', async () => {
    harness.guard.state.set(USER, { failedAttempts: 5, lockedUntil: new Date(Date.now() + 60000) });

    const { status } = await httpError(
      harness.service.replaceCredential(USER, uuid, { credential: { token: CANARY_FINE } }),
    );

    expect(status).toBe(423);
    expect(harness.github.callCount).toBe(0);
  });

  it('brings an undecryptable row back to active', async () => {
    harness.repo.rows[0].secretKeyId = 'deadbeef';

    const response = await harness.service.replaceCredential(USER, uuid, { credential: { token: CANARY_CLASSIC } });

    expect(response.status).toBe('active');
    expect(harness.repo.rows[0].secretKeyId).toBe(harness.encryption.keyId);
  });
});

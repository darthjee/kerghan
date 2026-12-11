import { HttpException } from '@nestjs/common';
import { LOCK_OWNER_ROW_SQL } from '../integration-store.service.js';
import { githubUserResponse } from './support/fake-github-client.js';
import { CANARY_CLASSIC, CANARY_FINE, CANARY_FRAGMENT, IntegrationsHarness } from './support/integrations-harness.js';
import {
  envelope,
  expectNoCanary,
  httpError,
  USER,
  useIntegrationsServiceHarness,
} from './support/integrations-service-spec.js';

describe('IntegrationsService (create)', () => {
  const currentHarness = useIntegrationsServiceHarness();
  let harness: IntegrationsHarness;

  beforeEach(() => {
    harness = currentHarness();
  });

  it('stores an active, encrypted integration and returns the allowlisted response', async () => {
    const response = await harness.service.create(USER, envelope());

    expect(response).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      provider: 'github',
      type: 'pat',
      label: 'Work',
      status: 'active',
      statusReason: null,
      secretHint: 'ghp_…a1b2',
      githubLogin: 'octocat',
      metadata: { tokenKind: 'classic', scopes: ['read:org', 'repo'], permissionsVerified: true },
      expiresAt: null,
      lastTestedAt: expect.any(String),
      nextTestAt: expect.any(String),
      lastTestResult: 'success',
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    expect(Date.parse(response.nextTestAt as string) - Date.parse(response.lastTestedAt as string)).toBe(30000);
    expectNoCanary(response);

    const [row] = harness.repo.rows;
    expect(row).toMatchObject({ userId: USER, labelNormalized: 'work', status: 'active', uuid: response.id });
    expect(row.secretCiphertext.toString('utf8')).not.toContain(CANARY_FRAGMENT);
    expect(harness.encryption.decrypt({
      keyId: row.secretKeyId,
      iv: row.secretIv,
      authTag: row.secretAuthTag,
      ciphertext: row.secretCiphertext,
      uuid: row.uuid,
      type: row.type,
    })?.reveal()).toEqual({ token: CANARY_CLASSIC });
  });

  it('stores the expiry GitHub reports', async () => {
    harness.github.respondWith(githubUserResponse({ tokenExpiration: '2030-01-01 00:00:00 UTC' }));

    expect((await harness.service.create(USER, envelope())).expiresAt).toBe('2030-01-01T00:00:00.000Z');
  });

  it('answers 400 INTEGRATION_FLOW_UNSUPPORTED for a type with no credential-paste strategy, without a GitHub call', async () => {
    const { status, body } = await httpError(harness.service.create(USER, envelope({ type: 'oauth_app' })));

    expect(status).toBe(400);
    expect(body.code).toBe('INTEGRATION_FLOW_UNSUPPORTED');
    expect(harness.github.callCount).toBe(0);
  });

  it('answers 400 VALIDATION_FAILED for a bad credential, without echoing it', async () => {
    const { status, body } = await httpError(
      harness.service.create(USER, envelope({ credential: { token: `gho_${CANARY_FRAGMENT}` } })),
    );

    expect(status).toBe(400);
    expect(body.code).toBe('VALIDATION_FAILED');
    expectNoCanary(body);
    expect(harness.github.callCount).toBe(0);
  });

  it('answers 423 while the cool-off is active, without a GitHub call', async () => {
    harness.guard.state.set(USER, { failedAttempts: 5, lockedUntil: new Date(Date.now() + 60000) });

    const { status, body } = await httpError(harness.service.create(USER, envelope()));

    expect(status).toBe(423);
    expect(body.code).toBe('INTEGRATION_CREDENTIAL_LOCKED');
    expect(harness.github.callCount).toBe(0);
  });

  it('answers 409 INTEGRATIONS_LIMIT_REACHED on the 21st create (default cap), without a GitHub call', async () => {
    for (let index = 0; index < 20; index += 1) {
      await harness.service.create(USER, envelope({ label: `Work ${index}` }));
    }
    harness.github.reset();

    const { status, body } = await httpError(harness.service.create(USER, envelope({ label: 'One more' })));

    expect(status).toBe(409);
    expect(body.code).toBe('INTEGRATIONS_LIMIT_REACHED');
    expect(harness.github.callCount).toBe(0);
    expect(harness.repo.rows).toHaveLength(20);
  });

  it('never exceeds the cap under concurrent creates, checking it again inside the locked insert', async () => {
    harness = currentHarness.rebuild({ maxPerUser: 2, maxAttempts: 10 });

    const results = await Promise.allSettled(
      Array.from({ length: 6 }, (_value, index) => harness.service.create(USER, envelope({ label: `Parallel ${index}` }))),
    );
    const rejected = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected');

    expect(harness.repo.rows).toHaveLength(2);
    expect(rejected).toHaveLength(4);
    rejected.forEach(({ reason }) => {
      expect((reason as HttpException).getStatus()).toBe(409);
      expect(((reason as HttpException).getResponse() as Record<string, unknown>).code).toBe('INTEGRATIONS_LIMIT_REACHED');
    });
    expect(harness.repo.lockQueries.map(([sql]) => sql)).toContain(LOCK_OWNER_ROW_SQL);
  });

  it('reads the cap from config and counts every status', async () => {
    harness = currentHarness.rebuild({ maxPerUser: 1 });
    await harness.service.create(USER, envelope());
    harness.repo.rows[0].status = 'invalid';

    expect((await httpError(harness.service.create(USER, envelope({ label: 'Other' })))).status).toBe(409);
    expect(await harness.service.create(8, envelope())).toMatchObject({ status: 'active' });
  });

  it('answers 409 INTEGRATION_LABEL_TAKEN for a case-insensitive duplicate, without a GitHub call', async () => {
    await harness.service.create(USER, envelope({ label: 'Work' }));
    harness.github.reset();

    const { status, body } = await httpError(harness.service.create(USER, envelope({ label: ' work ' })));

    expect(status).toBe(409);
    expect(body.code).toBe('INTEGRATION_LABEL_TAKEN');
    expect(harness.github.callCount).toBe(0);
  });

  it('allows the same label and the same GitHub identity for another user, fully isolated', async () => {
    const first = await harness.service.create(USER, envelope());
    const second = await harness.service.create(8, envelope());

    expect(second.githubLogin).toBe(first.githubLogin);
    expect(await harness.service.list(USER)).toHaveLength(1);
    expect(await harness.service.list(8)).toHaveLength(1);
  });

  it('allows the same GitHub identity twice for one user under different labels', async () => {
    await harness.service.create(USER, envelope({ label: 'A' }));
    await harness.service.create(USER, envelope({ label: 'B', credential: { token: CANARY_FINE } }));

    expect(await harness.service.list(USER)).toHaveLength(2);
  });

  it('answers 409 when a parallel create wins the label race', async () => {
    const repoSave = harness.repo.save;
    harness.repo.save = async (entity) => {
      harness.repo.save = repoSave;
      await repoSave({ ...entity, uuid: '99999999-9999-4999-8999-999999999999' });
      return repoSave(entity);
    };

    const { status, body } = await httpError(harness.service.create(USER, envelope()));

    expect(status).toBe(409);
    expect(body.code).toBe('INTEGRATION_LABEL_TAKEN');
  });
});

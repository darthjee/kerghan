import {
  forbidden,
  jsonResponse,
  rateLimited,
  redirect,
  replyOnce,
  serverError,
  timeout,
  unauthorized,
} from './support/github-builders.js';
import { stored, USER } from './support/integrations-github-fixtures.js';
import { buildGithubServiceHarness, GithubServiceHarness, START } from './support/integrations-github-harness.js';
import { deferred, fetchCalls, fetchMock, installNoNetworkGuard } from './support/no-network-guard.js';

describe('IntegrationsGithubService', () => {
  installNoNetworkGuard();

  let harness: GithubServiceHarness;

  beforeEach(() => {
    harness = buildGithubServiceHarness();
  });

  describe('non-usable integrations are never called', () => {
    it.each([
      ['expired', { expiresAt: new Date(START.getTime() - 1) }],
      ['invalid', { status: 'invalid' as const }],
      ['undecryptable', { status: 'undecryptable' as const }],
    ])('%s answers integration_unusable (status)', async (_name, options) => {
      const row = await harness.seed(options);

      expect(await harness.service.listRepositories(USER, row.id, 1)).toEqual({ kind: 'integration_unusable', reason: 'status' });
      expect(await harness.service.getRepository(USER, row.id, 5)).toEqual({ kind: 'integration_unusable', reason: 'status' });
      expect(fetchCalls()).toHaveLength(0);
    });

    it('a disabled type answers integration_unusable (type_disabled)', async () => {
      const row = await harness.seed({ type: 'github_app' });

      harness.enabled.github_app = false;

      expect(await harness.service.listRepositories(USER, row.id, 1)).toEqual({ kind: 'integration_unusable', reason: 'type_disabled' });
      expect(fetchCalls()).toHaveLength(0);
    });

    it('a row whose stored type is unknown answers type_disabled', async () => {
      const row = await harness.seed();

      stored(harness, row).type = 'gitlab';

      expect(await harness.service.listRepositories(USER, row.id, 1)).toEqual({ kind: 'integration_unusable', reason: 'type_disabled' });
    });

    it('an active row that fails to decrypt is set undecryptable, with no GitHub call', async () => {
      const row = await harness.seed();

      stored(harness, row).secretCiphertext = Buffer.from('garbage');

      expect(await harness.service.listRepositories(USER, row.id, 1)).toEqual({ kind: 'integration_unusable', reason: 'status' });
      expect(stored(harness, row).status).toBe('undecryptable');
      expect(fetchCalls()).toHaveLength(0);
    });
  });

  describe('status compare-and-set', () => {
    it.each([
      ['pat', 'bad_credentials'],
      ['oauth_app', 'revoked'],
    ] as const)('a %s 401 with the current credential sets it invalid + %s', async (type, reason) => {
      const row = await harness.seed({ type });

      replyOnce(fetchMock(), unauthorized());

      expect(await harness.service.listRepositories(USER, row.id, 1)).toEqual({ kind: 'invalid_credentials' });
      expect(stored(harness, row)).toMatchObject({ status: 'invalid', statusReason: reason });
    });

    it('a 401 from a call made before a Replace leaves the replaced integration active', async () => {
      const row = await harness.seed();
      const reply = deferred<Response>();

      fetchMock().mockImplementationOnce(() => reply.promise);
      const call = harness.service.listRepositories(USER, row.id, 1);

      await new Promise(setImmediate);
      harness.replace(row, 'ghp_REPLACEDtoken000000000000000000000000');
      reply.resolve((unauthorized().raw as () => Response)());

      expect(await call).toEqual({ kind: 'invalid_credentials' });
      expect(stored(harness, row)).toMatchObject({ status: 'active', statusReason: null });
    });

    it('a decrypt failure on a row replaced meanwhile leaves it active', async () => {
      const row = await harness.seed();
      const stale = { ...stored(harness, row), secretCiphertext: Buffer.from('garbage') };

      harness.replace(row);
      jest.spyOn(harness.store, 'findOwnedById').mockResolvedValueOnce(stale);

      expect(await harness.service.listRepositories(USER, row.id, 1)).toEqual({ kind: 'integration_unusable', reason: 'status' });
      expect(stored(harness, row).status).toBe('active');
    });

    it.each([
      ['404', 'uninstalled'],
      ['403', 'suspended'],
    ])('a mint %s from before a Replace leaves the integration active', async (status, _reason) => {
      const row = await harness.seed({ type: 'github_app' });
      const reply = deferred<Response>();

      fetchMock().mockImplementationOnce(() => reply.promise);
      const call = harness.service.listRepositories(USER, row.id, 1);

      await new Promise(setImmediate);
      harness.replace(row);
      reply.resolve(jsonResponse(Number(status), {}));

      expect(await call).toEqual({ kind: 'invalid_credentials' });
      expect(stored(harness, row).status).toBe('active');
    });

    it.each([
      [forbidden(), 'unavailable'],
      [serverError(), 'unavailable'],
      [timeout(), 'unavailable'],
      [rateLimited(new Date('2026-01-01T02:00:00Z')), 'rate_limited'],
      [redirect(), 'unavailable'],
    ])('a non-401 failure (%#) never changes the status', async (answer, kind) => {
      const row = await harness.seed();

      replyOnce(fetchMock(), answer);

      expect(await harness.service.listRepositories(USER, row.id, 1)).toMatchObject({ kind });
      expect(stored(harness, row)).toMatchObject({ status: 'active', statusReason: null });
    });
  });
});

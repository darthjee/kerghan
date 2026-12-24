import {
  githubRepo,
  listingPage,
  notFound,
  replyOnce,
} from './support/github-builders.js';
import { INTRUDER, stored, USER } from './support/integrations-github-fixtures.js';
import {
  buildGithubServiceHarness,
  CANARY_OAUTH_TOKEN,
  CANARY_PAT,
  GithubServiceHarness,
  START,
} from './support/integrations-github-harness.js';
import { fetchCalls, fetchMock, installNoNetworkGuard } from './support/no-network-guard.js';

describe('IntegrationsGithubService', () => {
  installNoNetworkGuard();

  let harness: GithubServiceHarness;

  beforeEach(() => {
    harness = buildGithubServiceHarness();
  });

  describe('integration identity', () => {
    it.each([
      ['listRepositories', (h: GithubServiceHarness, id: number) => h.service.listRepositories(USER, id, 1)],
      ['listHandleRepositories', (h: GithubServiceHarness, id: number) => h.service.listHandleRepositories(USER, id, 'octocat', 1)],
      ['getRepository', (h: GithubServiceHarness, id: number) => h.service.getRepository(USER, id, 5)],
    ])('%s answers missing for a missing or foreign id, with no GitHub call', async (_name, call) => {
      const foreign = await harness.seed({ userId: INTRUDER });

      expect(await call(harness, foreign.id)).toEqual({ kind: 'integration_unusable', reason: 'missing' });
      expect(await call(harness, 999)).toEqual({ kind: 'integration_unusable', reason: 'missing' });
      expect(fetchCalls()).toHaveLength(0);
    });

    it('answers missing for an integration deleted mid-sync', async () => {
      const row = await harness.seed();
      const page = listingPage(1, [githubRepo()], { hasNext: true });

      replyOnce(fetchMock(), page);
      expect(await harness.service.listRepositories(USER, row.id, 1)).toMatchObject({ kind: 'ok' });

      await harness.repo.delete({ id: row.id });

      expect(await harness.service.listRepositories(USER, row.id, 2)).toEqual({ kind: 'integration_unusable', reason: 'missing' });
      expect(fetchCalls()).toHaveLength(1);
    });

    it('loads the row with WHERE id = ? AND user_id = ?', async () => {
      const findOne = jest.spyOn(harness.repo, 'findOne');

      await harness.service.getRepository(USER, 42, 5);

      expect(findOne).toHaveBeenCalledWith({ where: { id: 42, userId: USER } });
    });
  });

  describe('listUsableIntegrations', () => {
    it('returns only usable integrations, oldest first, filtered by user_id in the query', async () => {
      const at = (minutes: number): Date => new Date(START.getTime() - minutes * 60_000);
      const newer = await harness.seed({ type: 'pat', createdAt: at(1), label: 'newer' });
      const older = await harness.seed({ type: 'oauth_app', createdAt: at(5), label: 'older' });
      const app = await harness.seed({ type: 'github_app', createdAt: at(3), label: 'app' });

      await harness.seed({ status: 'invalid', createdAt: at(9) });
      await harness.seed({ expiresAt: at(0.5), createdAt: at(8) });
      await harness.seed({ status: 'undecryptable', createdAt: at(7) });
      const unknownKey = await harness.seed({ createdAt: at(6) });
      stored(harness, unknownKey).secretKeyId = 'zzzzzzzz';
      await harness.seed({ userId: INTRUDER, createdAt: at(10) });
      const find = jest.spyOn(harness.repo, 'find');

      expect(await harness.service.listUsableIntegrations(USER)).toEqual([
        { id: older.id, uuid: older.uuid, label: 'older', type: 'oauth_app', provider: 'github', issuesWrite: 'writable' },
        { id: app.id, uuid: app.uuid, label: 'app', type: 'github_app', provider: 'github', issuesWrite: 'read_only' },
        { id: newer.id, uuid: newer.uuid, label: 'newer', type: 'pat', provider: 'github', issuesWrite: 'unknown' },
      ]);
      expect(find).toHaveBeenCalledWith({ where: { userId: USER }, order: { createdAt: 'ASC', id: 'ASC' } });

      harness.enabled.github_app = false;

      expect((await harness.service.listUsableIntegrations(USER)).map(({ id }) => id)).toEqual([older.id, newer.id]);
      expect(fetchCalls()).toHaveLength(0);
    });

    it('breaks a created_at tie by id', async () => {
      const first = await harness.seed({ createdAt: START });
      const second = await harness.seed({ createdAt: START });

      expect((await harness.service.listUsableIntegrations(USER)).map(({ id }) => id)).toEqual([first.id, second.id]);
    });
  });

  describe('listIntegrations', () => {
    it('returns every integration of the user, usable or not, oldest first, with allowlisted fields only', async () => {
      const at = (minutes: number): Date => new Date(START.getTime() - minutes * 60_000);
      const active = await harness.seed({ type: 'pat', createdAt: at(1), label: 'active' });
      const invalid = await harness.seed({ status: 'invalid', createdAt: at(9), label: 'invalid' });
      const app = await harness.seed({ type: 'github_app', createdAt: at(3), label: 'app' });

      await harness.seed({ userId: INTRUDER, createdAt: at(10) });
      harness.enabled.github_app = false;
      const find = jest.spyOn(harness.repo, 'find');

      expect(await harness.service.listIntegrations(USER)).toEqual([
        { id: invalid.id, uuid: invalid.uuid, label: 'invalid', type: 'pat', provider: 'github', issuesWrite: 'unknown' },
        { id: app.id, uuid: app.uuid, label: 'app', type: 'github_app', provider: 'github', issuesWrite: 'read_only' },
        { id: active.id, uuid: active.uuid, label: 'active', type: 'pat', provider: 'github', issuesWrite: 'unknown' },
      ]);
      expect(find).toHaveBeenCalledWith({ where: { userId: USER }, order: { createdAt: 'ASC', id: 'ASC' } });
      expect(fetchCalls()).toHaveLength(0);
    });
  });

  describe('requests', () => {
    it('lists pat / oauth_app repos from /user/repos with the stored token', async () => {
      const pat = await harness.seed({ type: 'pat' });
      const oauth = await harness.seed({ type: 'oauth_app' });

      replyOnce(fetchMock(), listingPage(1, []));
      replyOnce(fetchMock(), listingPage(1, []));
      await harness.service.listRepositories(USER, pat.id, 1, 'W/"e"');
      await harness.service.listRepositories(USER, oauth.id, 1);

      expect(fetchCalls().map(({ url }) => new URL(url).pathname)).toEqual(['/user/repos', '/user/repos']);
      expect(fetchCalls().map(({ headers }) => headers.Authorization)).toEqual([`Bearer ${CANARY_PAT}`, `Bearer ${CANARY_OAUTH_TOKEN}`]);
      expect(fetchCalls()[0].headers['If-None-Match']).toBe('W/"e"');
    });

    it('lists the handle with the given integration, or unauthenticated', async () => {
      const row = await harness.seed();

      replyOnce(fetchMock(), listingPage(1, []));
      replyOnce(fetchMock(), listingPage(1, []));
      await harness.service.listHandleRepositories(USER, row.id, 'Octo-Cat', 1);
      await harness.service.listHandleRepositories(USER, null, 'Octo-Cat', 1);

      expect(fetchCalls().map(({ url }) => new URL(url).pathname)).toEqual(['/users/Octo-Cat/repos', '/users/Octo-Cat/repos']);
      expect(fetchCalls()[0].headers.Authorization).toBe(`Bearer ${CANARY_PAT}`);
      expect(fetchCalls()[1].headers.Authorization).toBeUndefined();
    });

    it('answers the handle listing 404 as not_found', async () => {
      replyOnce(fetchMock(), notFound());

      expect(await harness.service.listHandleRepositories(USER, null, 'ghost', 1)).toEqual({ kind: 'not_found' });
    });
  });
});

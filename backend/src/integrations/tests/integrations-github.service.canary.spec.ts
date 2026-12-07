import { inspect } from 'node:util';
import { githubAppTestKey } from './support/github-app-test-key.js';
import {
  forbidden,
  githubRepo,
  jsonResponse,
  listingPage,
  notFound,
  rateLimited,
  redirect,
  replyOnce,
  repository,
  serverError,
  timeout,
  unauthorized,
} from './support/github-builders.js';
import { minted, USER } from './support/integrations-github-fixtures.js';
import {
  buildGithubServiceHarness,
  CANARY,
  CANARY_OAUTH_TOKEN,
  CANARY_PAT,
  GithubServiceHarness,
} from './support/integrations-github-harness.js';
import { fetchCalls, fetchMock, installNoNetworkGuard } from './support/no-network-guard.js';

describe('IntegrationsGithubService', () => {
  installNoNetworkGuard();

  let harness: GithubServiceHarness;

  beforeEach(() => {
    harness = buildGithubServiceHarness();
  });

  describe('credential canary sweep', () => {
    it('no credential, minted token, IV, private key or GitHub body leaves the service', async () => {
      const pat = await harness.seed({ type: 'pat' });
      const oauth = await harness.seed({ type: 'oauth_app' });
      const app = await harness.seed({ type: 'github_app' });
      const results: unknown[] = [];
      const cases = [listingPage(1, [githubRepo()]), unauthorized(), forbidden(), notFound(), serverError(), timeout(),
        redirect(), rateLimited(new Date('2026-01-01T02:00:00Z'))];

      for (const answer of cases) {
        for (const row of [pat, oauth]) {
          harness.replace(row, row.type === 'pat' ? CANARY_PAT : CANARY_OAUTH_TOKEN);
          replyOnce(fetchMock(), answer);
          results.push(await harness.service.listRepositories(USER, row.id, 1));
        }
        replyOnce(fetchMock(), answer);
        results.push(await harness.service.getRepository(USER, null, 5));
      }

      fetchMock().mockResolvedValueOnce(minted());
      replyOnce(fetchMock(), unauthorized());
      results.push(await harness.service.listRepositories(USER, app.id, 1));

      for (const mintStatus of [404, 403, 401]) {
        harness.tokens.evict(app.id);
        harness.replace(app);
        fetchMock().mockResolvedValueOnce(jsonResponse(mintStatus, { message: `${CANARY}BODY` }));
        results.push(await harness.service.listRepositories(USER, app.id, 1));
      }

      harness.tokens.evict(app.id);
      harness.replace(app);

      fetchMock().mockResolvedValueOnce(minted());
      replyOnce(fetchMock(), repository(githubRepo()));
      results.push(await harness.service.getRepository(USER, app.id, 5));

      const ivs = harness.repo.rows.flatMap((row) => [row.secretIv.toString('hex'), row.secretIv.toString('base64')]);
      const pemChunk = githubAppTestKey().base64Pem.slice(40, 80);
      const surfaced = [results, harness.logger.debug.mock.calls, harness.logger.info.mock.calls,
        harness.logger.warn.mock.calls, harness.logger.error.mock.calls]
        .map((value) => `${JSON.stringify(value)} ${inspect(value, { depth: 10 })}`)
        .join('\n');

      expect(fetchCalls().length).toBeGreaterThan(20);
      expect(surfaced).not.toContain(CANARY);
      expect(surfaced).not.toContain(pemChunk);
      ivs.forEach((iv) => expect(surfaced).not.toContain(iv));
      expect(harness.logger.warn).toHaveBeenCalledWith('github repo call failed', expect.objectContaining({
        integrationId: expect.any(Number),
        operation: 'list_repositories',
        result: 'invalid_credentials',
      }));
    });
  });
});

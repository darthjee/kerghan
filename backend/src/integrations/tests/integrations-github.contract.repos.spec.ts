import { integrationUnusable, replyOnce } from './support/github-builders.js';
import { ALL, AUTHENTICATED_ROWS, call, fakeResult } from './support/integrations-github-contract.js';
import { buildGithubServiceHarness, GithubServiceHarness } from './support/integrations-github-harness.js';
import { installNoNetworkGuard, fetchMock, fetchCalls } from './support/no-network-guard.js';

describe('IntegrationsGithubService ↔ FakeIntegrationsGithubService (fake fidelity)', () => {
  installNoNetworkGuard();

  let harness: GithubServiceHarness;

  beforeEach(() => {
    harness = buildGithubServiceHarness();
  });

  describe.each(AUTHENTICATED_ROWS)('%s', (_name, build, operations) => {
    it.each(operations)('%s with an integration answers what the fake answers', async (operation) => {
      const row = await harness.seed({ type: 'pat' });
      const githubCase = build();

      replyOnce(fetchMock(), githubCase);

      expect(await call(harness.service, operation, row.id)).toEqual(await fakeResult(githubCase, operation, row.id));
    });
  });

  describe.each(AUTHENTICATED_ROWS.filter(([name]) => name !== 'unauthorized'))('%s, unauthenticated', (_name, build, operations) => {
    it.each(operations.filter((operation) => operation !== 'listRepositories'))('%s answers what the fake answers', async (operation) => {
      const githubCase = build();

      replyOnce(fetchMock(), githubCase);

      expect(await call(harness.service, operation, null)).toEqual(await fakeResult(githubCase, operation, null));
    });
  });

  describe('integrationUnusable', () => {
    it.each(ALL)('missing: %s answers what the fake answers, with no GitHub call', async (operation) => {
      const githubCase = integrationUnusable('missing');

      expect(await call(harness.service, operation, 404)).toEqual(await fakeResult(githubCase, operation, 404));
      expect(fetchCalls()).toHaveLength(0);
    });

    it.each(ALL)('status: %s answers what the fake answers, with no GitHub call', async (operation) => {
      const row = await harness.seed({ status: 'invalid' });
      const githubCase = integrationUnusable('status');

      expect(await call(harness.service, operation, row.id)).toEqual(await fakeResult(githubCase, operation, row.id));
      expect(fetchCalls()).toHaveLength(0);
    });

    it.each(ALL)('type_disabled: %s answers what the fake answers, with no GitHub call', async (operation) => {
      const row = await harness.seed({ type: 'github_app' });
      const githubCase = integrationUnusable('type_disabled');

      harness.enabled.github_app = false;

      expect(await call(harness.service, operation, row.id)).toEqual(await fakeResult(githubCase, operation, row.id));
      expect(fetchCalls()).toHaveLength(0);
    });
  });
});

import { jsonResponse } from './support/github-builders.js';
import { ISSUE_REPO, MINT_PATH, USER } from './support/integrations-github-contract.js';
import { buildGithubServiceHarness, GithubServiceHarness, START } from './support/integrations-github-harness.js';
import { fetchCalls, fetchMock, installNoNetworkGuard } from './support/no-network-guard.js';

describe('IntegrationsGithubService.listOpenIssues', () => {
  installNoNetworkGuard();

  let harness: GithubServiceHarness;

  beforeEach(() => {
    harness = buildGithubServiceHarness();
  });

  it('mints a github_app token with the issue read permissions', async () => {
    const row = await harness.seed({ type: 'github_app' });
    const expiresAt = new Date(START.getTime() + 3_600_000).toISOString();

    fetchMock()
      .mockResolvedValueOnce(jsonResponse(201, { token: 'ghs_list', expires_at: expiresAt }))
      .mockResolvedValueOnce(jsonResponse(200, []));

    expect(await harness.service.listOpenIssues(USER, row.id, ISSUE_REPO, 1)).toMatchObject({ kind: 'ok' });

    const [mint] = fetchCalls();

    expect(mint.url).toMatch(MINT_PATH);
    expect(mint.init.body).toBe('{"permissions":{"issues":"read","metadata":"read"}}');
  });

  it('invalidates a pat integration on a 401', async () => {
    const row = await harness.seed({ type: 'pat' });

    fetchMock().mockResolvedValueOnce(jsonResponse(401, {}));

    expect(await harness.service.listOpenIssues(USER, row.id, ISSUE_REPO, 1)).toEqual({ kind: 'invalid_credentials' });
    expect(row.status).toBe('invalid');
  });

  it('answers integration_unusable for a foreign integration without a call', async () => {
    const row = await harness.seed({ type: 'pat', userId: USER + 1 });

    expect(await harness.service.listOpenIssues(USER, row.id, ISSUE_REPO, 1)).toMatchObject({ kind: 'integration_unusable' });
    expect(fetchCalls()).toHaveLength(0);
  });
});

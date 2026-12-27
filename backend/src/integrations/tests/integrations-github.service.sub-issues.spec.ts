import { jsonResponse } from './support/github-builders.js';
import { dependencyWritten } from './support/github-issue-builders.js';
import { parentFound } from './support/github-sub-issue-builders.js';
import {
  buildGithubServiceHarness,
  CANARY_INSTALLATION_TOKEN,
  GithubServiceHarness,
  START,
} from './support/integrations-github-harness.js';
import { fetchCalls, fetchMock, installNoNetworkGuard } from './support/no-network-guard.js';

const USER = 1;
const REPO = { githubId: 2 ** 31 + 7070, owner: 'octo-org', name: 'widgets' };
const NUMBER = 9;
const SUB_ISSUE_ID = 2 ** 31 + 7171;

/**
 * The mint's `201`.
 * @returns {Response} The response.
 */
function minted(): Response {
  return jsonResponse(201, { token: CANARY_INSTALLATION_TOKEN, expires_at: new Date(START.getTime() + 3_600_000).toISOString() });
}

describe('sub-issue operations (getParentIssue, addSubIssue, removeSubIssue)', () => {
  installNoNetworkGuard();

  let harness: GithubServiceHarness;

  beforeEach(() => {
    harness = buildGithubServiceHarness();
  });

  it('answers integration_unusable with no fetch for a missing integration', async () => {
    const unusable = { kind: 'integration_unusable', reason: 'missing' };

    expect(await harness.service.getParentIssue(USER, 404, REPO, NUMBER)).toEqual(unusable);
    expect(await harness.writer.addSubIssue(USER, 404, REPO, NUMBER, SUB_ISSUE_ID)).toEqual(unusable);
    expect(await harness.writer.removeSubIssue(USER, 404, REPO, NUMBER, SUB_ISSUE_ID)).toEqual(unusable);
    expect(fetchCalls()).toHaveLength(0);
  });

  it('a github_app get mints issues: read', async () => {
    const row = await harness.seed({ type: 'github_app' });

    fetchMock().mockResolvedValueOnce(minted()).mockResolvedValueOnce(parentFound(SUB_ISSUE_ID).raw());

    expect(await harness.service.getParentIssue(USER, row.id, REPO, NUMBER)).toEqual({ kind: 'ok', parentId: SUB_ISSUE_ID });
    expect(fetchCalls()[0].init.body).toBe('{"permissions":{"issues":"read","metadata":"read"}}');
  });

  it.each(['addSubIssue', 'removeSubIssue'] as const)('a github_app %s mints issues: write', async (operation) => {
    const row = await harness.seed({ type: 'github_app' });

    fetchMock().mockResolvedValueOnce(minted()).mockResolvedValueOnce(dependencyWritten(200).raw());

    expect(await harness.writer[operation](USER, row.id, REPO, NUMBER, SUB_ISSUE_ID)).toEqual({ kind: 'ok' });
    expect(fetchCalls()[0].init.body).toContain('"issues":"write"');
  });
});

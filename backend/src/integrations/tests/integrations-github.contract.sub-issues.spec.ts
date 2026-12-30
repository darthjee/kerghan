/**
 * The fidelity contract of the sub-issue client
 * (`docs/agents/modules/integrations/github-service/issues.md#operations`).
 *
 * - **Recorded mode (always runs, in CI).** Replays GitHub's answers as typed raw responses and
 *   asserts the outcome of each, the exact method/path/body sent (`sub_issue_id` only, never
 *   `replace_parent`), and that no redirect is ever followed.
 * - **Live mode (opt-in, skipped otherwise).** Enable it with `KERGHAN_GITHUB_CONTRACT_LIVE=1`,
 *   `KERGHAN_GITHUB_CONTRACT_TOKEN` (a token with `issues: write` on the repository),
 *   `KERGHAN_GITHUB_CONTRACT_REPO` (`owner/name`), `KERGHAN_GITHUB_CONTRACT_ISSUE` (the parent's
 *   number) and `KERGHAN_GITHUB_CONTRACT_SUB_ISSUE` (the number of an issue without a parent). It
 *   confirms that the `issues` permissions cover these endpoints and that "get parent" answers
 *   `404` when there is no parent.
 */
import type { GithubIssueRepo } from '../github/github-issue-results.js';
import { GithubSubIssueClientService } from '../github-sub-issue-client.service.js';
import { Secret } from '../secret.js';
import { jsonResponse } from './support/github-builders.js';
import { dependencyRefused, dependencyWritten } from './support/github-issue-builders.js';
import { noParent, parentFound } from './support/github-sub-issue-builders.js';
import { fetchCalls, fetchMock, installNoNetworkGuard } from './support/no-network-guard.js';
import { FakeClock } from '../../core/tests/support/fake-clock.js';

const REPO: GithubIssueRepo = { githubId: 2 ** 31 + 654, owner: 'octo-org', name: 'widgets' };
const NUMBER = 42;
const SUB_ISSUE_ID = 2 ** 31 + 987;
const TOKEN = new Secret('ghp_CANARYcanarySUBISSUE000000000000000f1');
const ORIGIN = 'https://api.github.com';
const ISSUE_URL = `${ORIGIN}/repos/octo-org/widgets/issues/${NUMBER}`;
const BODY = JSON.stringify({ sub_issue_id: SUB_ISSUE_ID });

describe('sub-issue contract (recorded)', () => {
  installNoNetworkGuard();

  const client = new GithubSubIssueClientService(new FakeClock(new Date('2026-01-01T00:00:00Z')));

  it.each([parentFound(SUB_ISSUE_ID), noParent(), dependencyRefused(403)])(
    'getParentIssue answers the builder\'s typed result for $name',
    async (builder) => {
      fetchMock().mockResolvedValueOnce(builder.raw());

      expect((await client.getParentIssue(TOKEN, REPO, NUMBER)).result).toEqual(builder.result);
      expect(fetchCalls()[0]).toMatchObject({ url: `${ISSUE_URL}/parent`, init: { method: 'GET' } });
    },
  );

  it.each([dependencyWritten(201), dependencyWritten(200), dependencyRefused(403), dependencyRefused(404), dependencyRefused(422)])(
    'both writes answer the builder\'s typed result for $name, sending sub_issue_id only',
    async (builder) => {
      fetchMock().mockResolvedValueOnce(builder.raw()).mockResolvedValueOnce(builder.raw());

      expect((await client.addSubIssue(TOKEN, REPO, NUMBER, SUB_ISSUE_ID)).result).toEqual(builder.result);
      expect((await client.removeSubIssue(TOKEN, REPO, NUMBER, SUB_ISSUE_ID)).result).toEqual(builder.result);

      const [add, remove] = fetchCalls();

      expect(add).toMatchObject({ url: `${ISSUE_URL}/sub_issues`, init: { method: 'POST', body: BODY } });
      expect(remove).toMatchObject({ url: `${ISSUE_URL}/sub_issue`, init: { method: 'DELETE', body: BODY } });
    },
  );

  it('a parent body without a usable id is unavailable', async () => {
    fetchMock().mockResolvedValueOnce(jsonResponse(200, { id: 'nope' }));

    expect((await client.getParentIssue(TOKEN, REPO, NUMBER)).result).toMatchObject({ kind: 'unavailable' });
  });

  it('a 301 is not followed and answers unavailable (redirect)', async () => {
    fetchMock().mockResolvedValueOnce(new Response(null, { status: 301, headers: { location: `${ORIGIN}/x` } }));

    expect((await client.getParentIssue(TOKEN, REPO, NUMBER)).result).toEqual({ kind: 'unavailable', reason: 'redirect' });
    expect(fetchCalls()).toHaveLength(1);
  });
});

const LIVE = process.env.KERGHAN_GITHUB_CONTRACT_LIVE === '1'
  && Boolean(process.env.KERGHAN_GITHUB_CONTRACT_TOKEN)
  && Boolean(process.env.KERGHAN_GITHUB_CONTRACT_REPO)
  && Boolean(process.env.KERGHAN_GITHUB_CONTRACT_ISSUE)
  && Boolean(process.env.KERGHAN_GITHUB_CONTRACT_SUB_ISSUE);
const liveDescribe = LIVE ? describe : describe.skip;

// No installNoNetworkGuard() here: this block talks to live GitHub.
liveDescribe('sub-issue contract (live, opt-in)', () => {
  const token = new Secret(process.env.KERGHAN_GITHUB_CONTRACT_TOKEN ?? '');
  const [owner, name] = (process.env.KERGHAN_GITHUB_CONTRACT_REPO ?? '/').split('/');
  const parentNumber = Number(process.env.KERGHAN_GITHUB_CONTRACT_ISSUE);
  const childNumber = Number(process.env.KERGHAN_GITHUB_CONTRACT_SUB_ISSUE);
  const client = new GithubSubIssueClientService(new FakeClock(new Date()));
  let repo: GithubIssueRepo;
  let childId: number;

  beforeAll(async () => {
    const headers = { Authorization: `Bearer ${token.reveal()}`, Accept: 'application/vnd.github+json', 'User-Agent': 'kerghan-contract' };
    const repoBody = await (await fetch(`${ORIGIN}/repos/${owner}/${name}`, { headers })).json() as { id: number };
    const childBody = await (await fetch(`${ORIGIN}/repos/${owner}/${name}/issues/${childNumber}`, { headers })).json() as { id: number };

    repo = { githubId: repoBody.id, owner, name };
    childId = childBody.id;
  });

  it('answers not_found without a parent, then round-trips add, get and remove', async () => {
    expect((await client.getParentIssue(token, repo, childNumber)).result).toEqual({ kind: 'not_found' });
    expect((await client.addSubIssue(token, repo, parentNumber, childId)).result).toEqual({ kind: 'ok' });
    expect((await client.getParentIssue(token, repo, childNumber)).result).toMatchObject({ kind: 'ok' });
    expect((await client.removeSubIssue(token, repo, parentNumber, childId)).result).toEqual({ kind: 'ok' });
  });
});

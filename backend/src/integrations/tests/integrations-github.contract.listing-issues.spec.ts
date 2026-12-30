/**
 * The fidelity contract of the open-issue listing
 * (`docs/agents/modules/integrations/github-service/issues.md#listing`): the exact URL, the page size cap, the
 * relationship hint fields (`parent_issue_url`, `issue_dependencies_summary`), the status mapping
 * and that neither `Link` addresses nor redirects are followed.
 */
import type { GithubIssueRepo } from '../github/github-issue-results.js';
import { GithubIssueListClientService } from '../github-issue-list-client.service.js';
import { ISSUE_LIST_MAX_BYTES } from '../github-issue-response.js';
import { Secret } from '../secret.js';
import { githubIssue, jsonResponse } from './support/github-builders.js';
import { rawIssue } from './support/github-raw.js';
import { fetchCalls, fetchMock, installNoNetworkGuard } from './support/no-network-guard.js';
import { FakeClock } from '../../core/tests/support/fake-clock.js';

const REPO: GithubIssueRepo = { githubId: 2 ** 31 + 654, owner: 'octo org', name: 'widgets' };
const TOKEN = new Secret('ghp_CANARYcanaryLISTING0000000000000000f1');
const URL_PAGE_2 = 'https://api.github.com/repos/octo%20org/widgets/issues?state=open&sort=created&direction=asc&per_page=100&page=2';
const NO_BLOCKERS = { issue_dependencies_summary: { blocked_by: 0, total_blocked_by: 0, blocking: 1 } };

describe('open-issue listing contract (recorded)', () => {
  installNoNetworkGuard();

  const client = new GithubIssueListClientService(new FakeClock(new Date('2026-01-01T00:00:00Z')));
  const list = async (page = 1) => (await client.listOpenIssues(TOKEN, REPO, page)).result;

  it('builds the fixed URL from the page and never follows the Link header', async () => {
    fetchMock().mockResolvedValueOnce(jsonResponse(200, [], { link: '<https://evil.example/?page=9>; rel="next"' }));

    expect(await list(2)).toEqual({ kind: 'ok', issues: [], ignored: 0, hasNext: true });
    expect(fetchCalls()).toHaveLength(1);
    expect(fetchCalls()[0]).toMatchObject({ url: URL_PAGE_2, init: { method: 'GET', redirect: 'manual' } });
  });

  it('reads no next page without rel="next"', async () => {
    fetchMock().mockResolvedValueOnce(jsonResponse(200, [], { link: '<https://api.github.com/x>; rel="prev"' }));

    expect(await list()).toMatchObject({ hasNext: false });
  });

  it.each([
    ['a parent', { ...NO_BLOCKERS, parent_issue_url: 'https://api.github.com/repos/o/r/issues/1' }, true],
    ['open blockers', { issue_dependencies_summary: { blocked_by: 1, total_blocked_by: 1 } }, true],
    ['closed blockers only', { issue_dependencies_summary: { blocked_by: 0, total_blocked_by: 2 } }, true],
    ['neither', NO_BLOCKERS, false],
    ['a null parent and no blockers', { ...NO_BLOCKERS, parent_issue_url: null }, false],
    ['no relationship fields', {}, true],
  ])('hints a reconcile for %s: %s', async (_name, extra, expected) => {
    fetchMock().mockResolvedValueOnce(jsonResponse(200, [{ ...rawIssue(githubIssue()), ...extra }]));

    expect(await list()).toMatchObject({ issues: [{ needsReconcile: expected }] });
  });

  it('flags pull requests, keeps labels and counts an unparseable entry', async () => {
    const issue = githubIssue({ labels: ['bug'] });
    const pull = githubIssue({ isPullRequest: true });
    const overLong = githubIssue({ title: 'x'.repeat(257) });

    fetchMock().mockResolvedValueOnce(jsonResponse(200, [issue, pull, overLong].map((entry) => rawIssue(entry))));

    expect(await list()).toMatchObject({
      issues: [{ id: issue.id, labels: ['bug'], isPullRequest: false }, { id: pull.id, isPullRequest: true }],
      ignored: 1,
    });
  });

  it.each([
    [401, { kind: 'invalid_credentials' }],
    [403, { kind: 'forbidden' }],
    [404, { kind: 'not_found' }],
    [410, { kind: 'gone' }],
    [301, { kind: 'moved' }],
    [302, { kind: 'unavailable', reason: 'redirect' }],
    [422, { kind: 'unavailable', reason: 'unexpected' }],
    [502, { kind: 'unavailable', reason: 'server_error' }],
  ])('maps a %i and follows nothing', async (status, expected) => {
    fetchMock().mockResolvedValueOnce(new Response('{}', { status, headers: { location: 'https://evil.example/' } }));

    expect(await list()).toEqual(expected);
    expect(fetchCalls()).toHaveLength(1);
  });

  it('maps an exhausted rate limit', async () => {
    fetchMock().mockResolvedValueOnce(jsonResponse(403, {}, { 'x-ratelimit-remaining': '0' }));

    expect(await list()).toMatchObject({ kind: 'rate_limited' });
  });

  it('a non-array body is unexpected', async () => {
    fetchMock().mockResolvedValueOnce(jsonResponse(200, { message: 'no' }));

    expect(await list()).toEqual({ kind: 'unavailable', reason: 'unexpected' });
  });

  it('caps a page at 100 maximum-size issues', async () => {
    expect(ISSUE_LIST_MAX_BYTES).toBe(50 * 1024 * 1024);

    fetchMock().mockResolvedValueOnce(new Response(`[${' '.repeat(ISSUE_LIST_MAX_BYTES)}]`, { status: 200 }));

    expect(await list()).toEqual({ kind: 'unavailable', reason: 'unexpected' });
  });
});

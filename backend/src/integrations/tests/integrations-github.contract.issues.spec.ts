import {
  GithubOperation,
  githubIssue,
  integrationUnusable,
  issue,
  issueMoved,
  issuePage,
  issueRedirectOffHost,
  issueRenamed,
  jsonResponse,
  replyOnce,
  unauthorized,
} from './support/github-builders.js';
import {
  CHANGES,
  ContractRow,
  ISSUE_OPERATIONS,
  ISSUE_READ_WRITE,
  ISSUE_REPO,
  ISSUE_ROWS,
  MINT_PATH,
  NUMBER,
  USER,
  callIssue,
  fakeIssueResult,
} from './support/integrations-github-contract.js';
import { buildGithubServiceHarness, GithubServiceHarness, START } from './support/integrations-github-harness.js';
import { installNoNetworkGuard, fetchMock, fetchCalls } from './support/no-network-guard.js';

describe('issue operations ↔ FakeIntegrationsGithubService (fake fidelity)', () => {
  installNoNetworkGuard();

  let harness: GithubServiceHarness;

  beforeEach(() => {
    harness = buildGithubServiceHarness();
  });

  describe.each(ISSUE_ROWS)('%s', (_name, build, operations) => {
    it.each(operations)('%s with a pat integration answers what the fake answers', async (operation) => {
      const row = await harness.seed({ type: 'pat' });
      const githubCase = build();

      replyOnce(fetchMock(), githubCase);

      const real = await callIssue({ reads: harness.service, writer: harness.writer }, operation, row.id);

      expect(real).toEqual(await fakeIssueResult(githubCase, operation, row.id));
    });
  });

  describe('with a github_app integration', () => {
    /**
     * A mint `201`.
     * @returns {Response} The response.
     */
    function minted(): Response {
      return jsonResponse(201, { token: 'ghs_issue-token', expires_at: new Date(START.getTime() + 3_600_000).toISOString() });
    }

    const APP_ROWS: ContractRow[] = ISSUE_ROWS.filter(([name]) => ['issue', 'notFound', 'forbidden', 'issueGone', 'issueMoved', 'serverError'].includes(name));

    describe.each(APP_ROWS)('%s', (_name, build, operations) => {
      it.each(operations)('%s answers what the fake answers', async (operation) => {
        const row = await harness.seed({ type: 'github_app' });
        const githubCase = build();

        fetchMock().mockResolvedValueOnce(minted());
        replyOnce(fetchMock(), githubCase);

        const real = await callIssue({ reads: harness.service, writer: harness.writer }, operation, row.id);

        expect(real).toEqual(await fakeIssueResult(githubCase, operation, row.id));
      });
    });

    it.each([
      ['getIssue', '{"permissions":{"issues":"read","metadata":"read"}}'],
      ['probeIssues', '{"permissions":{"issues":"read","metadata":"read"}}'],
      ['updateIssue', '{"permissions":{"issues":"write"}}'],
    ])('%s mints its token with exactly its own permissions', async (operation, body) => {
      const row = await harness.seed({ type: 'github_app' });

      fetchMock().mockResolvedValueOnce(minted());
      replyOnce(fetchMock(), operation === 'probeIssues' ? issuePage([]) : issue(githubIssue()));

      await callIssue({ reads: harness.service, writer: harness.writer }, operation as GithubOperation, row.id);

      const [mint] = fetchCalls();

      expect(new URL(mint.url).pathname).toBe(MINT_PATH);
      expect(mint.init.body).toBe(body);
    });

    it('answers unavailable (unexpected) for a freshly minted token that GitHub refuses with a 401', async () => {
      const row = await harness.seed({ type: 'github_app' });

      fetchMock().mockResolvedValueOnce(minted());
      replyOnce(fetchMock(), unauthorized());

      expect(await harness.service.getIssue(USER, row.id, ISSUE_REPO, NUMBER)).toEqual({ kind: 'unavailable', reason: 'unexpected' });
    });
  });

  describe('requests', () => {
    it('sends GET /repos/{owner}/{name}/issues/{number} with If-None-Match, URL-encoding the names', async () => {
      const row = await harness.seed({ type: 'pat' });

      replyOnce(fetchMock(), issue(githubIssue()));
      await harness.service.getIssue(USER, row.id, { ...ISSUE_REPO, owner: 'o w', name: 'a/b' }, NUMBER, 'W/"old"');

      const [call, ...rest] = fetchCalls();

      expect(rest).toEqual([]);
      expect(call.url).toBe(`https://api.github.com/repos/o%20w/a%2Fb/issues/${NUMBER}`);
      expect(call.init.method).toBe('GET');
      expect(call.init.redirect).toBe('manual');
      expect(call.headers['If-None-Match']).toBe('W/"old"');
    });

    it('sends GET /repos/{owner}/{name}/issues?per_page=1 for the probe', async () => {
      const row = await harness.seed({ type: 'pat' });

      replyOnce(fetchMock(), issuePage([]));
      await harness.service.probeIssues(USER, row.id, ISSUE_REPO);

      expect(fetchCalls().map(({ url, init }) => [init.method, url]))
        .toEqual([['GET', 'https://api.github.com/repos/octo-org/widgets/issues?per_page=1']]);
    });

    it('sends PATCH with exactly the given diff', async () => {
      const row = await harness.seed({ type: 'pat' });

      replyOnce(fetchMock(), issue(githubIssue()));
      await harness.writer.updateIssue(USER, row.id, ISSUE_REPO, NUMBER, CHANGES);

      const [call, ...rest] = fetchCalls();

      expect(rest).toEqual([]);
      expect(call.init.method).toBe('PATCH');
      expect(call.url).toBe(`https://api.github.com/repos/octo-org/widgets/issues/${NUMBER}`);
      expect(call.init.body).toBe('{"title":"New title","state":"closed"}');
    });

    it.each(['issueMoved', 'issueRedirectOffHost'])('%s makes a single call, to the original URL', async (name) => {
      const row = await harness.seed({ type: 'pat' });

      replyOnce(fetchMock(), name === 'issueMoved' ? issueMoved() : issueRedirectOffHost());
      await harness.service.getIssue(USER, row.id, ISSUE_REPO, NUMBER);

      expect(fetchCalls().map(({ url }) => url)).toEqual([`https://api.github.com/repos/octo-org/widgets/issues/${NUMBER}`]);
    });

    it.each(ISSUE_READ_WRITE)('issueRenamed: %s makes exactly two calls, the second to the rebuilt rename URL, with the same body', async (operation) => {
      const row = await harness.seed({ type: 'pat' });

      replyOnce(fetchMock(), issueRenamed(ISSUE_REPO, NUMBER, githubIssue(), { owner: 'renamed-org', name: 'gadgets' }));
      await callIssue({ reads: harness.service, writer: harness.writer }, operation, row.id);

      const calls = fetchCalls();

      expect(calls).toHaveLength(2);
      expect(calls[1].url).toBe(`https://api.github.com/repositories/${ISSUE_REPO.githubId}/issues/${NUMBER}`);
      expect(calls[1].init.method).toBe(calls[0].init.method);
      expect(calls[1].init.body).toBe(calls[0].init.body);
    });

    it('integrationUnusable makes no GitHub call, for every issue operation', async () => {
      for (const operation of ISSUE_OPERATIONS) {
        const answer = await callIssue({ reads: harness.service, writer: harness.writer }, operation, 404);

        expect(answer).toEqual(await fakeIssueResult(integrationUnusable('missing'), operation, 404));
      }

      expect(fetchCalls()).toHaveLength(0);
    });
  });
});

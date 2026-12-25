/**
 * The fidelity contract of the "blocked by" dependency client
 * (`docs/agents/specs/issue-dependencies/sync.md#github-service-operations-integrations-module`).
 *
 * - **Recorded mode (always runs, in CI).** Replays the shapes of GitHub's `200`, `201`, `204`,
 *   `404`, `403` and `422` answers for `/repos/{owner}/{name}/issues/{number}/dependencies/blocked_by`
 *   (and its `/{issue_id}` tail) as typed raw responses (no recorded JSON files), and asserts the
 *   outcome of each, the exact method/path/body sent, and that no redirect is ever followed.
 * - **Live mode (opt-in, skipped otherwise).** Runs the same cases against live GitHub, with the
 *   no-network guard not installed for its block. Enable it with `KERGHAN_GITHUB_CONTRACT_LIVE=1`,
 *   `KERGHAN_GITHUB_CONTRACT_TOKEN` (a token with `issues: write` on the repository),
 *   `KERGHAN_GITHUB_CONTRACT_REPO` (`owner/name`), `KERGHAN_GITHUB_CONTRACT_ISSUE` (the blocked
 *   issue's number) and `KERGHAN_GITHUB_CONTRACT_BLOCKING_ISSUE` (another issue's number, to add
 *   and remove as a blocker). This is what confirms empirically whether the `issues: write`
 *   permission `updateIssue` already requires actually covers these endpoints (undocumented by
 *   GitHub's own REST reference): if `addBlockedBy`/`removeBlockedBy` answer `forbidden` here, the
 *   working assumption is wrong and `github-installation-permissions.ts` needs a new permission.
 */
import type { GithubIssueRepo } from '../github/github-issue-results.js';
import { GithubDependencyClientService } from '../github-dependency-client.service.js';
import { Secret } from '../secret.js';
import { jsonResponse } from './support/github-builders.js';
import { blockedByListing, dependencyRefused, dependencyWritten } from './support/github-issue-builders.js';
import { fetchCalls, fetchMock, installNoNetworkGuard } from './support/no-network-guard.js';
import { FakeClock } from '../../core/tests/support/fake-clock.js';

const REPO: GithubIssueRepo = { githubId: 2 ** 31 + 654, owner: 'octo-org', name: 'widgets' };
const NUMBER = 42;
const BLOCKING_GITHUB_ID = 2 ** 31 + 987;
const TOKEN = new Secret('ghp_CANARYcanaryDEPENDENCY00000000000000f1');
const ORIGIN = 'https://api.github.com';
const PATH = `${ORIGIN}/repos/octo-org/widgets/issues/${NUMBER}/dependencies/blocked_by`;

describe('dependency contract (recorded)', () => {
  installNoNetworkGuard();

  const client = new GithubDependencyClientService(new FakeClock(new Date('2026-01-01T00:00:00Z')));

  it.each([blockedByListing([BLOCKING_GITHUB_ID]), blockedByListing([]), dependencyRefused(403), dependencyRefused(404)])(
    'getBlockedBy answers the builder\'s typed result for $name',
    async (builder) => {
      fetchMock().mockResolvedValueOnce(builder.raw());

      expect((await client.getBlockedBy(TOKEN, REPO, NUMBER)).result).toEqual(builder.result);
    },
  );

  it.each([dependencyWritten(201), dependencyWritten(200), dependencyWritten(204), dependencyRefused(403), dependencyRefused(404), dependencyRefused(422)])(
    'both writes answer the builder\'s typed result for $name',
    async (builder) => {
      fetchMock().mockResolvedValueOnce(builder.raw()).mockResolvedValueOnce(builder.raw());

      expect((await client.addBlockedBy(TOKEN, REPO, NUMBER, BLOCKING_GITHUB_ID)).result).toEqual(builder.result);
      expect((await client.removeBlockedBy(TOKEN, REPO, NUMBER, BLOCKING_GITHUB_ID)).result).toEqual(builder.result);
    },
  );

  describe('getBlockedBy', () => {
    it('a 200 array is ok with the blocking ids, dropping malformed entries', async () => {
      fetchMock().mockResolvedValueOnce(jsonResponse(200, [{ id: BLOCKING_GITHUB_ID }, { id: 'not-a-number' }, { no_id: true }]));

      expect((await client.getBlockedBy(TOKEN, REPO, NUMBER)).result).toEqual({ kind: 'ok', blockingIds: [BLOCKING_GITHUB_ID] });

      const [call] = fetchCalls();

      expect(call.init.method).toBe('GET');
      expect(call.url).toBe(`${PATH}?per_page=100`);
    });

    it('a 403 is forbidden', async () => {
      fetchMock().mockResolvedValueOnce(jsonResponse(403, { message: 'Resource not accessible' }));

      expect((await client.getBlockedBy(TOKEN, REPO, NUMBER)).result).toEqual({ kind: 'forbidden' });
    });

    it('a 404 is not_found', async () => {
      fetchMock().mockResolvedValueOnce(jsonResponse(404, { message: 'Not Found' }));

      expect((await client.getBlockedBy(TOKEN, REPO, NUMBER)).result).toEqual({ kind: 'not_found' });
    });

    it('a 301 is not followed and answers unavailable (redirect)', async () => {
      fetchMock().mockResolvedValueOnce(new Response(null, { status: 301, headers: { location: `${ORIGIN}/x` } }));

      expect((await client.getBlockedBy(TOKEN, REPO, NUMBER)).result).toEqual({ kind: 'unavailable', reason: 'redirect' });
      expect(fetchCalls()).toHaveLength(1);
    });
  });

  describe('addBlockedBy', () => {
    it('sends POST with { issue_id } and a 201 is ok', async () => {
      fetchMock().mockResolvedValueOnce(jsonResponse(201, { message: 'created' }));

      expect((await client.addBlockedBy(TOKEN, REPO, NUMBER, BLOCKING_GITHUB_ID)).result).toEqual({ kind: 'ok' });

      const [call] = fetchCalls();

      expect(call.init.method).toBe('POST');
      expect(call.url).toBe(PATH);
      expect(call.init.body).toBe(JSON.stringify({ issue_id: BLOCKING_GITHUB_ID }));
    });

    it('a 422 is unprocessable', async () => {
      fetchMock().mockResolvedValueOnce(jsonResponse(422, { message: 'Validation failed' }));

      expect((await client.addBlockedBy(TOKEN, REPO, NUMBER, BLOCKING_GITHUB_ID)).result).toEqual({ kind: 'unprocessable' });
    });

    it('a 403 is forbidden', async () => {
      fetchMock().mockResolvedValueOnce(jsonResponse(403, { message: 'Resource not accessible' }));

      expect((await client.addBlockedBy(TOKEN, REPO, NUMBER, BLOCKING_GITHUB_ID)).result).toEqual({ kind: 'forbidden' });
    });
  });

  describe('removeBlockedBy', () => {
    it('sends DELETE to the item path and a 204 is ok', async () => {
      fetchMock().mockResolvedValueOnce(new Response(null, { status: 204 }));

      expect((await client.removeBlockedBy(TOKEN, REPO, NUMBER, BLOCKING_GITHUB_ID)).result).toEqual({ kind: 'ok' });

      const [call] = fetchCalls();

      expect(call.init.method).toBe('DELETE');
      expect(call.url).toBe(`${PATH}/${BLOCKING_GITHUB_ID}`);
    });

    it('a 404 classifies as not_found (the caller treats it as success)', async () => {
      fetchMock().mockResolvedValueOnce(jsonResponse(404, { message: 'Not Found' }));

      expect((await client.removeBlockedBy(TOKEN, REPO, NUMBER, BLOCKING_GITHUB_ID)).result).toEqual({ kind: 'not_found' });
    });
  });

  it('a 5xx is unavailable (server_error), for every operation', async () => {
    fetchMock()
      .mockResolvedValueOnce(jsonResponse(502, { message: 'Server Error' }))
      .mockResolvedValueOnce(jsonResponse(502, { message: 'Server Error' }))
      .mockResolvedValueOnce(jsonResponse(502, { message: 'Server Error' }));

    expect((await client.getBlockedBy(TOKEN, REPO, NUMBER)).result).toEqual({ kind: 'unavailable', reason: 'server_error' });
    expect((await client.addBlockedBy(TOKEN, REPO, NUMBER, BLOCKING_GITHUB_ID)).result).toEqual({ kind: 'unavailable', reason: 'server_error' });
    expect((await client.removeBlockedBy(TOKEN, REPO, NUMBER, BLOCKING_GITHUB_ID)).result).toEqual({ kind: 'unavailable', reason: 'server_error' });
  });
});

const LIVE = process.env.KERGHAN_GITHUB_CONTRACT_LIVE === '1'
  && Boolean(process.env.KERGHAN_GITHUB_CONTRACT_TOKEN)
  && Boolean(process.env.KERGHAN_GITHUB_CONTRACT_REPO)
  && Boolean(process.env.KERGHAN_GITHUB_CONTRACT_ISSUE)
  && Boolean(process.env.KERGHAN_GITHUB_CONTRACT_BLOCKING_ISSUE);
const liveDescribe = LIVE ? describe : describe.skip;

// No installNoNetworkGuard() here: this block talks to live GitHub.
liveDescribe('dependency contract (live, opt-in)', () => {
  const token = new Secret(process.env.KERGHAN_GITHUB_CONTRACT_TOKEN ?? '');
  const [owner, name] = (process.env.KERGHAN_GITHUB_CONTRACT_REPO ?? '/').split('/');
  const issueNumber = Number(process.env.KERGHAN_GITHUB_CONTRACT_ISSUE);
  const blockingNumber = Number(process.env.KERGHAN_GITHUB_CONTRACT_BLOCKING_ISSUE);
  const client = new GithubDependencyClientService(new FakeClock(new Date()));
  let repo: GithubIssueRepo;
  let blockingGithubId: number;

  beforeAll(async () => {
    const headers = { Authorization: `Bearer ${token.reveal()}`, Accept: 'application/vnd.github+json', 'User-Agent': 'kerghan-contract' };
    const repoResponse = await fetch(`${ORIGIN}/repos/${owner}/${name}`, { headers });
    const repoBody = await repoResponse.json() as { id: number };

    repo = { githubId: repoBody.id, owner, name };

    const blockingResponse = await fetch(`${ORIGIN}/repos/${owner}/${name}/issues/${blockingNumber}`, { headers });
    const blockingBody = await blockingResponse.json() as { id: number };

    blockingGithubId = blockingBody.id;
  });

  it('the live getBlockedBy is ok', async () => {
    expect((await client.getBlockedBy(token, repo, issueNumber)).result).toMatchObject({ kind: 'ok' });
  });

  it('a live add then remove round-trips without forbidden (confirms the GitHub App permission)', async () => {
    const added = await client.addBlockedBy(token, repo, issueNumber, blockingGithubId);

    expect(added.result).toEqual({ kind: 'ok' });

    const removed = await client.removeBlockedBy(token, repo, issueNumber, blockingGithubId);

    expect(['ok', 'not_found']).toContain(removed.result.kind);
  });
});

/**
 * The fidelity contract of the two label writes
 * (`docs/agents/modules/integrations/github-service/issues.md#operations`).
 *
 * - **Recorded mode (always runs, in CI).** Replays GitHub's documented answers of
 *   `POST /repos/{owner}/{name}/issues/{number}/labels` and `DELETE .../labels/{name}` as typed raw
 *   responses, and asserts the exact method, path and body sent, each outcome, and that no redirect
 *   is followed.
 * - **Live mode (opt-in, skipped otherwise).** Runs against live GitHub and records what GitHub
 *   does not document. Enable it with `KERGHAN_GITHUB_CONTRACT_LIVE=1`,
 *   `KERGHAN_GITHUB_CONTRACT_TOKEN` (a token with `issues: write` on the repository),
 *   `KERGHAN_GITHUB_CONTRACT_REPO` (`owner/name`) and `KERGHAN_GITHUB_CONTRACT_ISSUE` (an issue
 *   number). It creates, renames and deletes `kerghan-contract-*` labels on that repository.
 *
 * **Unverified until the live mode is run:** that adding a label the repository does not have
 * creates it; how GitHub compares names of different case; what `DELETE` of a label not on the
 * issue answers; whether the issue's `ETag` changes after a label is renamed or deleted on the
 * repository; and what GitHub does with a name over 50 characters.
 */
import type { GithubIssueRepo } from '../github/github-issue-results.js';
import { GithubLabelClientService } from '../github-label-client.service.js';
import { Secret } from '../secret.js';
import { jsonResponse } from './support/github-builders.js';
import { fetchCalls, fetchMock, installNoNetworkGuard } from './support/no-network-guard.js';
import { FakeClock } from '../../core/tests/support/fake-clock.js';

const REPO: GithubIssueRepo = { githubId: 2 ** 31 + 654, owner: 'octo-org', name: 'widgets' };
const NUMBER = 42;
const TOKEN = new Secret('ghp_CANARYcanaryLABELS000000000000000000f1');
const ORIGIN = 'https://api.github.com';
const PATH = `${ORIGIN}/repos/octo-org/widgets/issues/${NUMBER}/labels`;

describe('label contract (recorded)', () => {
  installNoNetworkGuard();

  const client = new GithubLabelClientService(new FakeClock(new Date('2026-01-01T00:00:00Z')));
  const add = () => client.addLabels(TOKEN, REPO, NUMBER, ['bug', 'Ready for QA']);
  const remove = (name = 'bug') => client.removeLabel(TOKEN, REPO, NUMBER, name);

  it('adds with POST { labels } and reads back every name of the issue', async () => {
    fetchMock().mockResolvedValueOnce(jsonResponse(200, [{ id: 1, name: 'bug' }, { id: 2, name: 'ready for qa' }, { id: 3 }]));

    expect((await add()).result).toEqual({ kind: 'ok', labels: ['bug', 'ready for qa'] });

    const [call] = fetchCalls();

    expect([call.init.method, call.url, call.init.body]).toEqual(['POST', PATH, '{"labels":["bug","Ready for QA"]}']);
  });

  it('answers unexpected for a 200 that is not a list', async () => {
    fetchMock().mockResolvedValueOnce(jsonResponse(200, { name: 'bug' }));

    expect((await add()).result).toEqual({ kind: 'unavailable', reason: 'unexpected' });
  });

  it('removes with DELETE and no body, the name encoded as one path segment', async () => {
    fetchMock().mockResolvedValueOnce(jsonResponse(200, []));

    expect((await remove('area/ui #1? 🚀')).result).toEqual({ kind: 'ok' });

    const [call] = fetchCalls();

    expect([call.init.method, call.url, call.init.body])
      .toEqual(['DELETE', `${PATH}/area%2Fui%20%231%3F%20%F0%9F%9A%80`, undefined]);
  });

  it.each(['', '.', '..'])('never sends a name no segment can carry (%j)', (name) => {
    expect(() => remove(name)).toThrow(RangeError);
    expect(fetchCalls()).toHaveLength(0);
  });

  it.each([
    [401, 'invalid_credentials'],
    [403, 'forbidden'],
    [404, 'not_found'],
    [410, 'gone'],
    [422, 'unprocessable'],
  ])('both writes answer %s as %s', async (status, kind) => {
    fetchMock()
      .mockResolvedValueOnce(jsonResponse(status, { message: 'Refused CANARYcanaryBODY' }))
      .mockResolvedValueOnce(jsonResponse(status, { message: 'Refused CANARYcanaryBODY' }));

    expect((await add()).result).toEqual({ kind });
    expect((await remove()).result).toEqual({ kind });
  });

  it('a 301 is not followed and answers unavailable (redirect)', async () => {
    const moved = (): Response => new Response(null, { status: 301, headers: { location: `${ORIGIN}/x` } });

    fetchMock().mockResolvedValueOnce(moved()).mockResolvedValueOnce(moved());

    expect((await add()).result).toEqual({ kind: 'unavailable', reason: 'redirect' });
    expect((await remove()).result).toEqual({ kind: 'unavailable', reason: 'redirect' });
    expect(fetchCalls()).toHaveLength(2);
  });

  it('a rate limit is rate_limited and a 5xx is a server error', async () => {
    fetchMock()
      .mockResolvedValueOnce(jsonResponse(403, {}, { 'retry-after': '60' }))
      .mockResolvedValueOnce(jsonResponse(502, {}));

    expect((await add()).result).toEqual({ kind: 'rate_limited', resetAt: new Date('2026-01-01T00:01:00Z') });
    expect((await remove()).result).toEqual({ kind: 'unavailable', reason: 'server_error' });
  });
});

const LIVE = process.env.KERGHAN_GITHUB_CONTRACT_LIVE === '1'
  && Boolean(process.env.KERGHAN_GITHUB_CONTRACT_TOKEN)
  && Boolean(process.env.KERGHAN_GITHUB_CONTRACT_REPO)
  && Boolean(process.env.KERGHAN_GITHUB_CONTRACT_ISSUE);
const liveDescribe = LIVE ? describe : describe.skip;

// No installNoNetworkGuard() here: this block talks to live GitHub.
liveDescribe('label contract (live, opt-in)', () => {
  const token = new Secret(process.env.KERGHAN_GITHUB_CONTRACT_TOKEN ?? '');
  const [owner, name] = (process.env.KERGHAN_GITHUB_CONTRACT_REPO ?? '/').split('/');
  const number = Number(process.env.KERGHAN_GITHUB_CONTRACT_ISSUE);
  const client = new GithubLabelClientService(new FakeClock(new Date()));
  const prefix = `kerghan-contract-${Date.now()}`;
  const repoUrl = `${ORIGIN}/repos/${owner}/${name}`;
  const headers = { Authorization: `Bearer ${token.reveal()}`, Accept: 'application/vnd.github+json', 'User-Agent': 'kerghan-contract' };
  let repo: GithubIssueRepo;

  const record = (what: string, value: unknown): void => {
    // eslint-disable-next-line no-console
    console.log(`[label contract] ${what}: ${JSON.stringify(value)}`);
  };
  const issueEtag = async (): Promise<string | null> => (await fetch(`${repoUrl}/issues/${number}`, { headers })).headers.get('etag');
  const repoLabel = (method: 'PATCH' | 'DELETE', label: string, body?: object): Promise<Response> => fetch(
    `${repoUrl}/labels/${encodeURIComponent(label)}`,
    { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) },
  );

  beforeAll(async () => {
    const body = await (await fetch(repoUrl, { headers })).json() as { id: number };

    repo = { githubId: body.id, owner, name };
  });

  afterAll(async () => {
    for (const label of [`${prefix} a/b`, `${prefix}-renamed`, `${prefix}-long-${'x'.repeat(60)}`]) await repoLabel('DELETE', label);
  });

  it('auto-creation: adding a label the repository lacks', async () => {
    const added = await client.addLabels(token, repo, number, [`${prefix} a/b`]);

    record('auto-creation', added.result);
    expect(added.result).toMatchObject({ kind: 'ok' });
  });

  it('case handling: adding the same name in another case', async () => {
    record('case handling', (await client.addLabels(token, repo, number, [`${prefix} a/b`.toUpperCase()])).result);
  });

  it('DELETE of a label on the issue, then of the same label no longer on it', async () => {
    expect((await client.removeLabel(token, repo, number, `${prefix} a/b`)).result).toEqual({ kind: 'ok' });
    record('DELETE of an absent label', (await client.removeLabel(token, repo, number, `${prefix} a/b`)).result);
  });

  it('the issue ETag after a rename and after a delete on the repository', async () => {
    await client.addLabels(token, repo, number, [`${prefix} a/b`]);

    const before = await issueEtag();

    await repoLabel('PATCH', `${prefix} a/b`, { new_name: `${prefix}-renamed` });

    const renamed = await issueEtag();

    await repoLabel('DELETE', `${prefix}-renamed`);
    record('ETag changes on rename, delete', [before !== renamed, renamed !== await issueEtag()]);
  });

  it('a name over 50 characters', async () => {
    record('long name', (await client.addLabels(token, repo, number, [`${prefix}-long-${'x'.repeat(60)}`])).result);
  });
});

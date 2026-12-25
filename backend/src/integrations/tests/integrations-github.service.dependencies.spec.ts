import { jsonResponse } from './support/github-builders.js';
import {
  buildGithubServiceHarness,
  CANARY_INSTALLATION_TOKEN,
  CANARY_PAT,
  GithubServiceHarness,
  START,
} from './support/integrations-github-harness.js';
import { fetchCalls, fetchMock, installNoNetworkGuard } from './support/no-network-guard.js';

const USER = 1;
const REPO = { githubId: 2 ** 31 + 7070, owner: 'octo-org', name: 'widgets' };
const NUMBER = 9;
const BLOCKING_GITHUB_ID = 2 ** 31 + 7171;
const READ_MINT = '{"permissions":{"issues":"read","metadata":"read"}}';

/**
 * The mint's `201`.
 * @returns {Response} The response.
 */
function minted(): Response {
  return jsonResponse(201, { token: CANARY_INSTALLATION_TOKEN, expires_at: new Date(START.getTime() + 3_600_000).toISOString() });
}

describe('dependency operations (getBlockedBy, addBlockedBy, removeBlockedBy)', () => {
  installNoNetworkGuard();

  let harness: GithubServiceHarness;

  beforeEach(() => {
    harness = buildGithubServiceHarness();
  });

  it('getBlockedBy answers integration_unusable with no fetch for a missing integration', async () => {
    expect(await harness.service.getBlockedBy(USER, 404, REPO, NUMBER)).toEqual({ kind: 'integration_unusable', reason: 'missing' });
    expect(fetchCalls()).toHaveLength(0);
  });

  it('getBlockedBy sends GET with the stored token and answers the blocking ids', async () => {
    const row = await harness.seed();

    fetchMock().mockResolvedValueOnce(jsonResponse(200, [{ id: BLOCKING_GITHUB_ID }]));

    expect(await harness.service.getBlockedBy(USER, row.id, REPO, NUMBER)).toEqual({ kind: 'ok', blockingIds: [BLOCKING_GITHUB_ID] });
    expect(fetchCalls()[0].headers.Authorization).toBe(`Bearer ${CANARY_PAT}`);
    expect(fetchCalls()[0].init.method).toBe('GET');
  });

  it('a github_app call mints getBlockedBy with the issue read set', async () => {
    const row = await harness.seed({ type: 'github_app' });

    fetchMock().mockResolvedValueOnce(minted());
    fetchMock().mockResolvedValueOnce(jsonResponse(200, []));

    await harness.service.getBlockedBy(USER, row.id, REPO, NUMBER);

    const [mint] = fetchCalls();

    expect(mint.init.body).toBe(READ_MINT);
  });

  it('getBlockedBy works on an installation still on issues: read, which refuses a write mint', async () => {
    const row = await harness.seed({ type: 'github_app' });

    fetchMock().mockImplementation(async (url: unknown, init: unknown) => {
      if (!String(url).endsWith('/access_tokens')) return jsonResponse(200, [{ id: BLOCKING_GITHUB_ID }]);

      return (init as RequestInit).body === READ_MINT ? minted() : jsonResponse(422, { message: 'permissions not granted' });
    });

    expect(await harness.service.getBlockedBy(USER, row.id, REPO, NUMBER)).toEqual({ kind: 'ok', blockingIds: [BLOCKING_GITHUB_ID] });
  });

  it('a refused mint answers getBlockedBy unavailable (unexpected) and leaves the integration active', async () => {
    const row = await harness.seed({ type: 'github_app' });

    fetchMock().mockResolvedValueOnce(jsonResponse(422, { message: 'permissions not granted' }));

    expect(await harness.service.getBlockedBy(USER, row.id, REPO, NUMBER)).toEqual({ kind: 'unavailable', reason: 'unexpected' });
    expect(fetchCalls()).toHaveLength(1);
    expect(harness.repo.rows.find((candidate) => candidate.id === row.id)).toMatchObject({ status: 'active', statusReason: null });
  });

  it('addBlockedBy sends POST { issue_id } and answers ok', async () => {
    const row = await harness.seed();

    fetchMock().mockResolvedValueOnce(jsonResponse(201, {}));

    expect(await harness.writer.addBlockedBy(USER, row.id, REPO, NUMBER, BLOCKING_GITHUB_ID)).toEqual({ kind: 'ok' });
    expect(fetchCalls()[0].init.method).toBe('POST');
    expect(fetchCalls()[0].init.body).toBe(JSON.stringify({ issue_id: BLOCKING_GITHUB_ID }));
  });

  it('addBlockedBy mints with exactly { issues: write }', async () => {
    const row = await harness.seed({ type: 'github_app' });

    fetchMock().mockResolvedValueOnce(minted());
    fetchMock().mockResolvedValueOnce(jsonResponse(201, {}));

    await harness.writer.addBlockedBy(USER, row.id, REPO, NUMBER, BLOCKING_GITHUB_ID);

    expect(fetchCalls()[0].init.body).toBe('{"permissions":{"issues":"write"}}');
  });

  it('removeBlockedBy sends DELETE to the item path and a 404 classifies as not_found', async () => {
    const row = await harness.seed();

    fetchMock().mockResolvedValueOnce(jsonResponse(404, { message: 'Not Found' }));

    expect(await harness.writer.removeBlockedBy(USER, row.id, REPO, NUMBER, BLOCKING_GITHUB_ID)).toEqual({ kind: 'not_found' });
    expect(fetchCalls()[0].init.method).toBe('DELETE');
    expect(fetchCalls()[0].url).toBe(`https://api.github.com/repos/octo-org/widgets/issues/${NUMBER}/dependencies/blocked_by/${BLOCKING_GITHUB_ID}`);
  });

  it('a 403 on addBlockedBy is forbidden and does not invalidate the integration', async () => {
    const row = await harness.seed();

    fetchMock().mockResolvedValueOnce(jsonResponse(403, { message: 'Resource not accessible' }));

    expect(await harness.writer.addBlockedBy(USER, row.id, REPO, NUMBER, BLOCKING_GITHUB_ID)).toEqual({ kind: 'forbidden' });
    expect(harness.repo.rows.find((candidate) => candidate.id === row.id)).toMatchObject({ status: 'active', statusReason: null });
  });

  it('a pat 401 on removeBlockedBy sets the integration invalid', async () => {
    const row = await harness.seed();

    fetchMock().mockResolvedValueOnce(jsonResponse(401, { message: 'Bad credentials' }));

    expect(await harness.writer.removeBlockedBy(USER, row.id, REPO, NUMBER, BLOCKING_GITHUB_ID)).toEqual({ kind: 'invalid_credentials' });
    expect(harness.repo.rows.find((candidate) => candidate.id === row.id)).toMatchObject({ status: 'invalid', statusReason: 'bad_credentials' });
  });

  it('never uses the read token of getBlockedBy for addBlockedBy', async () => {
    const row = await harness.seed({ type: 'github_app' });

    fetchMock().mockResolvedValueOnce(minted());
    fetchMock().mockResolvedValueOnce(jsonResponse(200, []));
    fetchMock().mockResolvedValueOnce(minted());
    fetchMock().mockResolvedValueOnce(jsonResponse(201, {}));

    await harness.service.getBlockedBy(USER, row.id, REPO, NUMBER);
    await harness.writer.addBlockedBy(USER, row.id, REPO, NUMBER, BLOCKING_GITHUB_ID);

    expect(fetchCalls().map(({ init }) => init.body)).toEqual([
      READ_MINT,
      undefined,
      '{"permissions":{"issues":"write"}}',
      JSON.stringify({ issue_id: BLOCKING_GITHUB_ID }),
    ]);
  });
});

import { DEFAULT_RATE_LIMIT, jsonResponse, rateLimitHeaders } from './support/github-builders.js';
import { START, TOKEN, useGithubRepoClient } from './support/github-repo-client-harness.js';
import { fetchCalls, fetchMock } from './support/no-network-guard.js';

describe('GithubRepoClientService', () => {
  const repo = useGithubRepoClient();

  describe('error mapping', () => {
    const listing = (): Promise<{ result: unknown }> => repo.client.listUserRepos(TOKEN, 1, 'W/"x"');
    const handle = (): Promise<{ result: unknown }> => repo.client.listHandleRepos(TOKEN, 'octocat', 1);
    const repository = (): Promise<{ result: unknown }> => repo.client.getRepositoryById(TOKEN, 1);

    it.each([
      ['304 on a listing', listing, () => new Response(null, { status: 304, headers: rateLimitHeaders() }),
        { kind: 'not_modified', rateLimit: DEFAULT_RATE_LIMIT }],
      ['304 on getRepository', repository, () => new Response(null, { status: 304 }),
        { kind: 'unavailable', reason: 'unexpected' }],
      ['401 authenticated', listing, () => jsonResponse(401, {}), { kind: 'invalid_credentials' }],
      ['other 403 on a listing', listing, () => jsonResponse(403, {}), { kind: 'unavailable', reason: 'forbidden' }],
      ['other 403 on getRepository', repository, () => jsonResponse(403, {}), { kind: 'not_found' }],
      ['404 on getRepository', repository, () => jsonResponse(404, {}), { kind: 'not_found' }],
      ['404 on the handle listing', handle, () => jsonResponse(404, {}), { kind: 'not_found' }],
      ['404 on another listing', listing, () => jsonResponse(404, {}), { kind: 'unavailable', reason: 'unexpected' }],
      ['301 same-origin', listing,
        () => new Response(null, { status: 301, headers: { location: 'https://api.github.com/user/repos' } }),
        { kind: 'unavailable', reason: 'redirect' }],
      ['302', repository,
        () => new Response(null, { status: 302, headers: { location: 'https://api.github.com/repositories/2' } }),
        { kind: 'unavailable', reason: 'redirect' }],
      ['307', handle, () => new Response(null, { status: 307 }), { kind: 'unavailable', reason: 'redirect' }],
      ['500', listing, () => jsonResponse(500, {}), { kind: 'unavailable', reason: 'server_error' }],
      ['503', repository, () => jsonResponse(503, {}), { kind: 'unavailable', reason: 'server_error' }],
      ['422', listing, () => jsonResponse(422, {}), { kind: 'unavailable', reason: 'unexpected' }],
      ['201', listing, () => jsonResponse(201, []), { kind: 'unavailable', reason: 'unexpected' }],
    ])('maps %s', async (_name, call, response, expected) => {
      fetchMock().mockResolvedValueOnce(response());

      expect((await call()).result).toEqual(expected);
    });

    it('maps a 401 without a credential to unavailable (unexpected)', async () => {
      fetchMock().mockResolvedValueOnce(jsonResponse(401, {}));

      expect((await repo.client.getRepositoryById(null, 1)).result).toEqual({ kind: 'unavailable', reason: 'unexpected' });
    });

    it.each([403, 429])('maps a %i with X-RateLimit-Remaining: 0 to rate_limited at X-RateLimit-Reset', async (status) => {
      fetchMock().mockResolvedValueOnce(jsonResponse(status, {}, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1767229800' }));

      expect((await listing()).result).toEqual({ kind: 'rate_limited', resetAt: new Date(1_767_229_800_000) });
    });

    it.each([403, 429])('maps a %i with Retry-After to rate_limited at now + Retry-After (FakeClock)', async (status) => {
      repo.clock.advance(5_000);
      fetchMock().mockResolvedValueOnce(jsonResponse(status, {}, { 'retry-after': '60' }));

      expect((await repository()).result).toEqual({ kind: 'rate_limited', resetAt: new Date(START.getTime() + 65_000) });
    });

    it('answers rate_limited with a null resetAt when GitHub gave no reset', async () => {
      fetchMock().mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'x-ratelimit-remaining': '0' } }));

      expect((await listing()).result).toEqual({ kind: 'rate_limited', resetAt: null });
    });

    it('detects rate limits from headers only, never from the body', async () => {
      fetchMock().mockResolvedValueOnce(jsonResponse(403, { message: 'API rate limit exceeded' }));

      expect((await listing()).result).toEqual({ kind: 'unavailable', reason: 'forbidden' });
    });

    it.each([
      ['timeout', new DOMException('timed out', 'TimeoutError'), 'timeout'],
      ['network failure', new TypeError('fetch failed'), 'network_error'],
    ])('maps a %s to unavailable', async (_name, error, reason) => {
      fetchMock().mockRejectedValueOnce(error);

      expect(await listing()).toEqual({ result: { kind: 'unavailable', reason }, rateLimit: null, status: null });
    });

    it('never follows a 3xx: one fetch call, with redirect: manual', async () => {
      fetchMock().mockResolvedValueOnce(new Response(null, { status: 301, headers: { location: 'https://evil.example.com/' } }));

      await listing();

      expect(fetchCalls()).toHaveLength(1);
      expect(fetchCalls()[0].init.redirect).toBe('manual');
    });
  });
});

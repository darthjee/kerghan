import { GITHUB_REPO_LISTING_MAX_BODY_BYTES, GITHUB_REPO_MAX_BODY_BYTES } from '../github-repo-client.service.js';
import { githubRepo, jsonResponse, DEFAULT_RATE_LIMIT, rawRepo } from './support/github-builders.js';
import { TOKEN, useGithubRepoClient } from './support/github-repo-client-harness.js';
import { fetchMock } from './support/no-network-guard.js';

describe('GithubRepoClientService', () => {
  const harness = useGithubRepoClient();

  describe('bodies', () => {
    it('maps the four fields only, and returns the ETag, hasNext and rate-limit fields', async () => {
      const repo = githubRepo({ private: true });

      fetchMock().mockResolvedValueOnce(jsonResponse(200, [rawRepo(repo)], { etag: 'W/"e1"' }));

      expect((await harness.client.listUserRepos(TOKEN, 1)).result).toEqual({
        kind: 'ok',
        repos: [repo],
        etag: 'W/"e1"',
        hasNext: false,
        rateLimit: DEFAULT_RATE_LIMIT,
      });
    });

    it('reads the installation listing from { repositories }', async () => {
      const repo = githubRepo();

      fetchMock().mockResolvedValueOnce(jsonResponse(200, { total_count: 1, repositories: [rawRepo(repo)] }));

      expect((await harness.client.listInstallationRepos(TOKEN, 1)).result).toMatchObject({ kind: 'ok', repos: [repo] });
    });

    it('drops malformed entries', async () => {
      const good = githubRepo();
      const entries = [
        rawRepo(good),
        { ...rawRepo(githubRepo()), id: 0 },
        { ...rawRepo(githubRepo()), id: 2 ** 53 },
        { ...rawRepo(githubRepo()), id: 1.5 },
        { ...rawRepo(githubRepo()), id: '12' },
        { ...rawRepo(githubRepo()), owner: { login: 'x'.repeat(40) } },
        { ...rawRepo(githubRepo()), owner: null },
        { ...rawRepo(githubRepo()), name: 'n'.repeat(101) },
        { ...rawRepo(githubRepo()), name: '' },
        { ...rawRepo(githubRepo()), private: 'false' },
        null,
        'repo',
      ];

      fetchMock().mockResolvedValueOnce(jsonResponse(200, entries));

      expect((await harness.client.listUserRepos(TOKEN, 1)).result).toMatchObject({ kind: 'ok', repos: [good] });
    });

    it.each([
      ['a non-array listing', () => harness.client.listUserRepos(TOKEN, 1), { repositories: [] }],
      ['an installation body without repositories', () => harness.client.listInstallationRepos(TOKEN, 1), []],
      ['a malformed repository', () => harness.client.getRepositoryById(TOKEN, 1), { id: 'x' }],
    ])('answers unavailable (unexpected) for %s', async (_name, call, body) => {
      fetchMock().mockResolvedValueOnce(jsonResponse(200, body));

      expect((await call()).result).toEqual({ kind: 'unavailable', reason: 'unexpected' });
    });

    it('answers unavailable (unexpected) for a non-JSON body', async () => {
      fetchMock().mockResolvedValueOnce(new Response('not json', { status: 200 }));

      expect((await harness.client.listUserRepos(TOKEN, 1)).result).toEqual({ kind: 'unavailable', reason: 'unexpected' });
    });

    it('answers unavailable (unexpected) for a listing body over 2 MiB', async () => {
      fetchMock().mockResolvedValueOnce(new Response('x'.repeat(GITHUB_REPO_LISTING_MAX_BODY_BYTES + 1), { status: 200 }));

      expect((await harness.client.listUserRepos(TOKEN, 1)).result).toEqual({ kind: 'unavailable', reason: 'unexpected' });
    });

    it('answers unavailable (unexpected) for a repository body over 64 KiB', async () => {
      fetchMock().mockResolvedValueOnce(new Response('x'.repeat(GITHUB_REPO_MAX_BODY_BYTES + 1), { status: 200 }));

      expect((await harness.client.getRepositoryById(TOKEN, 1)).result).toEqual({ kind: 'unavailable', reason: 'unexpected' });
    });

    it('reads a listing body just under the 2 MiB cap', async () => {
      const repo = githubRepo();
      const body = JSON.stringify([rawRepo(repo)]);
      const padded = `${body.slice(0, -1)}${' '.repeat(GITHUB_REPO_LISTING_MAX_BODY_BYTES - body.length)}]`;

      fetchMock().mockResolvedValueOnce(new Response(padded, { status: 200 }));

      expect((await harness.client.listUserRepos(TOKEN, 1)).result).toMatchObject({ kind: 'ok', repos: [repo] });
    });
  });
});

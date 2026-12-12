import { GITHUB_API_VERSION } from '../github-client.service.js';
import { jsonResponse } from './support/github-builders.js';
import { TOKEN, useGithubRepoClient } from './support/github-repo-client-harness.js';
import { fetchCalls, fetchMock } from './support/no-network-guard.js';

describe('GithubRepoClientService', () => {
  const repo = useGithubRepoClient();

  describe('requests', () => {
    beforeEach(() => {
      fetchMock().mockImplementation(async () =>
        jsonResponse(200, [], { link: '<https://api.github.com/user/repos?page=2>; rel="next"' }));
    });

    it.each([
      ['listUserRepos', () => repo.client.listUserRepos(TOKEN, 1),
        'https://api.github.com/user/repos?affiliation=owner,collaborator,organization_member&visibility=all&sort=created&direction=asc&per_page=100&page=1'],
      ['listInstallationRepos', () => repo.client.listInstallationRepos(TOKEN, 3),
        'https://api.github.com/installation/repositories?per_page=100&page=3'],
      ['listHandleRepos', () => repo.client.listHandleRepos(TOKEN, 'octocat', 2),
        'https://api.github.com/users/octocat/repos?type=owner&sort=created&direction=asc&per_page=100&page=2'],
      ['getRepositoryById', () => repo.client.getRepositoryById(TOKEN, 2 ** 40),
        `https://api.github.com/repositories/${2 ** 40}`],
    ])('%s calls exactly its fixed endpoint with GET and redirect: manual', async (_name, call, url) => {
      await call();

      const [only] = fetchCalls();

      expect(fetchCalls()).toHaveLength(1);
      expect(only.url).toBe(url);
      expect(only.init.method).toBe('GET');
      expect(only.init.redirect).toBe('manual');
      expect(only.headers).toMatchObject({
        Authorization: `Bearer ${TOKEN.reveal()}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': GITHUB_API_VERSION,
      });
    });

    it('builds every page URL itself, never requesting the Link URL (same-origin included)', async () => {
      const first = await repo.client.listUserRepos(TOKEN, 1);
      const second = await repo.client.listUserRepos(TOKEN, 2);

      expect(first.result).toMatchObject({ kind: 'ok', hasNext: true });
      expect(second.result).toMatchObject({ kind: 'ok', hasNext: true });
      expect(fetchCalls().map(({ url }) => new URL(url).searchParams.get('page'))).toEqual(['1', '2']);
      expect(fetchCalls().map(({ url }) => url)).not.toContain('https://api.github.com/user/repos?page=2');
    });

    it('targets only https://api.github.com', async () => {
      await repo.client.listUserRepos(TOKEN, 1);
      await repo.client.listHandleRepos(null, 'octocat', 1);
      await repo.client.getRepositoryById(null, 1);

      fetchCalls().forEach(({ url }) => expect(new URL(url).origin).toBe('https://api.github.com'));
    });

    it('sends no Authorization header without a token', async () => {
      await repo.client.listHandleRepos(null, 'octocat', 1);
      await repo.client.getRepositoryById(null, 5);

      fetchCalls().forEach(({ headers }) => {
        expect(Object.keys(headers).map((name) => name.toLowerCase())).not.toContain('authorization');
        expect(headers['User-Agent']).toBe('kerghan');
      });
    });

    it('URL-encodes the handle in the path', async () => {
      await repo.client.listHandleRepos(null, 'a/../b?x=1#y', 1);

      expect(fetchCalls()[0].url)
        .toBe('https://api.github.com/users/a%2F..%2Fb%3Fx%3D1%23y/repos?type=owner&sort=created&direction=asc&per_page=100&page=1');
    });

    it('sends a passed etag as If-None-Match, and none otherwise', async () => {
      await repo.client.listUserRepos(TOKEN, 1, 'W/"abc"');
      await repo.client.listUserRepos(TOKEN, 1);

      expect(fetchCalls()[0].headers['If-None-Match']).toBe('W/"abc"');
      expect(fetchCalls()[1].headers['If-None-Match']).toBeUndefined();
    });

    it('refuses a non-positive page or githubId without a call', async () => {
      expect(() => repo.client.listUserRepos(TOKEN, 0)).toThrow(RangeError);
      await expect(repo.client.getRepositoryById(TOKEN, -1)).rejects.toThrow(RangeError);
      expect(fetchCalls()).toHaveLength(0);
    });
  });
});

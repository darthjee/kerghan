import { GithubStrategy } from '../github/github.strategy.js';
import type { IntegrationsGithubService } from '../github/integrations-github.service.js';

function fakeGithubService(): jest.Mocked<Pick<IntegrationsGithubService, 'listRepositories' | 'listHandleRepositories'>> {
  return {
    listRepositories: jest.fn(),
    listHandleRepositories: jest.fn(),
  };
}

describe('GithubStrategy', () => {
  it('is registered under the github provider', () => {
    const strategy = new GithubStrategy(fakeGithubService() as unknown as IntegrationsGithubService);

    expect(strategy.provider).toBe('github');
  });

  it('delegates listRepositories to IntegrationsGithubService', async () => {
    const github = fakeGithubService();
    const result = { kind: 'not_found' } as const;
    github.listRepositories.mockResolvedValue(result);
    const strategy = new GithubStrategy(github as unknown as IntegrationsGithubService);

    await expect(strategy.listRepositories(1, 2, 3, 'etag')).resolves.toBe(result);
    expect(github.listRepositories).toHaveBeenCalledWith(1, 2, 3, 'etag');
  });

  it('delegates listHandleRepositories to IntegrationsGithubService', async () => {
    const github = fakeGithubService();
    const result = { kind: 'not_found' } as const;
    github.listHandleRepositories.mockResolvedValue(result);
    const strategy = new GithubStrategy(github as unknown as IntegrationsGithubService);

    await expect(strategy.listHandleRepositories(1, null, 'octocat', 3, 'etag')).resolves.toBe(result);
    expect(github.listHandleRepositories).toHaveBeenCalledWith(1, null, 'octocat', 3, 'etag');
  });
});

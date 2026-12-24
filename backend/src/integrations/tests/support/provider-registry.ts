import type { FakeIntegrationsGithubService } from './fake-integrations-github.service.js';
import { ProviderRegistry, type ProviderStrategy } from '../../integrations-github.public.js';

/**
 * A real `ProviderRegistry`, with the `'github'` strategy delegating to the
 * given fake read service — for test harnesses that wire `SourceRunner`
 * (and anything else routed through the provider registry) without
 * booting the real `IntegrationsModule`.
 * @param github - The fake `IntegrationsGithubService`.
 * @returns The registry, with `'github'` as its only registered provider.
 */
export function githubProviderRegistry(github: FakeIntegrationsGithubService): ProviderRegistry {
  const strategy: ProviderStrategy = {
    provider: 'github',
    listRepositories: (...args) => github.listRepositories(...args),
    listHandleRepositories: (...args) => github.listHandleRepositories(...args),
  };

  return new ProviderRegistry([strategy]);
}

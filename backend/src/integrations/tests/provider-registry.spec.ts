import { ProviderRegistry } from '../providers/provider-registry.js';
import type { ProviderStrategy } from '../providers/provider-strategy.js';

function strategy(provider: ProviderStrategy['provider']): ProviderStrategy {
  return {
    provider,
    listRepositories: jest.fn(),
    listHandleRepositories: jest.fn(),
  };
}

describe('ProviderRegistry', () => {
  const github = strategy('github');
  const registry = new ProviderRegistry([github]);

  it('resolves the registered provider', () => {
    expect(registry.get('github')).toBe(github);
    expect(registry.find('github')).toBe(github);
  });

  it('rejects an unknown provider', () => {
    expect(() => registry.get('gitlab' as ProviderStrategy['provider'])).toThrow('unknown provider');
    expect(registry.find('gitlab' as ProviderStrategy['provider'])).toBeUndefined();
  });
});

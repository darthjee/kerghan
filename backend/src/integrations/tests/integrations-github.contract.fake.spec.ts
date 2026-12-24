import { FakeIntegrationsGithubService } from './support/fake-integrations-github.service.js';
import { notFound, serverError } from './support/github-builders.js';
import { USER } from './support/integrations-github-contract.js';
import { buildGithubServiceHarness } from './support/integrations-github-harness.js';

describe('FakeIntegrationsGithubService', () => {
  it('logs every call, uses answers in order with the last one sticking, and throws when unscripted', async () => {
    const fake = new FakeIntegrationsGithubService();

    fake.script(1, 'listRepositories', '*', notFound(), serverError());

    expect(await fake.listRepositories(USER, 1, 1)).toEqual({ kind: 'unavailable', reason: 'unexpected' });
    expect(await fake.listRepositories(USER, 1, 2)).toEqual({ kind: 'unavailable', reason: 'server_error' });
    expect(await fake.listRepositories(USER, 1, 3)).toEqual({ kind: 'unavailable', reason: 'server_error' });
    await expect(fake.getRepository(USER, 1, 5)).rejects.toThrow('unscripted');
    expect(await fake.listUsableIntegrations(USER)).toEqual([]);
    expect(fake.calls.map(({ operation }) => operation))
      .toEqual(['listRepositories', 'listRepositories', 'listRepositories', 'getRepository', 'listUsableIntegrations']);
    expect(fake.githubCalls()).toHaveLength(4);
  });

  it('holds an answer on a deferred promise until the spec releases it', async () => {
    const fake = new FakeIntegrationsGithubService();
    const held = fake.hold(null, 'listHandleRepositories', 1);
    let settled = false;
    const pending = fake.listHandleRepositories(USER, null, 'octocat', 1).then((result) => {
      settled = true;
      return result;
    });

    await new Promise(setImmediate);
    expect(settled).toBe(false);

    held.resolve({ kind: 'not_found' });

    expect(await pending).toEqual({ kind: 'not_found' });
  });

  it('answers the usable list it was given', async () => {
    const fake = new FakeIntegrationsGithubService();
    const refs = [{ id: 1, uuid: 'u', label: 'l', type: 'pat' as const, provider: 'github' as const, issuesWrite: 'writable' as const }];

    fake.setUsable(USER, refs);

    expect(await fake.listUsableIntegrations(USER)).toEqual(refs);
    expect(await fake.listIntegrations(USER)).toEqual(refs);
  });

  it('answers the full list it was given, logged as a non-GitHub call', async () => {
    const fake = new FakeIntegrationsGithubService();
    const usable = [{ id: 1, uuid: 'u', label: 'l', type: 'pat' as const, provider: 'github' as const, issuesWrite: 'writable' as const }];
    const all = [
      ...usable,
      { id: 2, uuid: 'v', label: 'm', type: 'oauth_app' as const, provider: 'github' as const, issuesWrite: 'writable' as const },
    ];

    fake.setUsable(USER, usable).setIntegrations(USER, all);

    expect(await fake.listIntegrations(USER)).toEqual(all);
    expect(await fake.listUsableIntegrations(USER)).toEqual(usable);
    expect(fake.calls.map(({ operation }) => operation)).toEqual(['listIntegrations', 'listUsableIntegrations']);
    expect(fake.githubCalls()).toEqual([]);
  });

  it('matches the real service: listIntegrations keeps the same allowlisted keys as listUsableIntegrations', async () => {
    const harness = buildGithubServiceHarness();
    const row = await harness.seed({ type: 'pat', label: 'kept', status: 'invalid' });
    const refs = await harness.service.listIntegrations(USER);

    expect(refs).toEqual([{ id: row.id, uuid: row.uuid, label: 'kept', type: 'pat', provider: 'github', issuesWrite: 'unknown' }]);
    expect(Object.keys(refs[0]).sort()).toEqual(['id', 'issuesWrite', 'label', 'provider', 'type', 'uuid']);
  });
});

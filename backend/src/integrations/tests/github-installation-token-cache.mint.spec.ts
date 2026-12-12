import { inspect } from 'node:util';
import { GithubInstallationTokenCache, INSTALLATION_TOKEN_EXPIRY_MARGIN_MS } from '../github-installation-token-cache.js';
import { githubRepo, listingPage } from './support/github-builders.js';
import {
  HOUR,
  MINT_PATH,
  mintedFor as minted,
  mints,
  paths,
  USER,
  useInstallationTokenCache,
} from './support/installation-token-cache-harness.js';
import { CANARY, CANARY_INSTALLATION_TOKEN, START } from './support/integrations-github-harness.js';
import { deferred, fetchCalls, fetchMock } from './support/no-network-guard.js';

describe('GitHub App installation tokens', () => {
  const cache = useInstallationTokenCache();
  const { list, okPage } = cache;

  it('mints with {"permissions":{"metadata":"read"}} only, then lists /installation/repositories with it', async () => {
    fetchMock().mockResolvedValueOnce(minted());
    okPage();

    expect(await list()).toMatchObject({ kind: 'ok' });
    expect(paths()).toEqual([MINT_PATH, '/installation/repositories']);
    expect(fetchCalls()[0].init.body).toBe('{"permissions":{"metadata":"read"}}');
    expect(fetchCalls()[1].headers.Authorization).toBe(`Bearer ${CANARY_INSTALLATION_TOKEN}`);
  });

  it('serves concurrent calls with one mint (deferred fetch reply)', async () => {
    const mint = deferred<Response>();

    fetchMock().mockImplementationOnce(() => mint.promise);
    fetchMock().mockImplementation(async (url: string) => {
      const page = listingPage(1, [githubRepo()]).raw as (shape: 'array' | 'installation') => Response;

      return page(url.includes('/installation/') ? 'installation' : 'array');
    });

    const calls = [list(), list(), cache.harness.service.listHandleRepositories(USER, cache.row.id, 'octocat', 1)];

    await new Promise(setImmediate);
    mint.resolve(minted());

    expect((await Promise.all(calls)).map(({ kind }) => kind)).toEqual(['ok', 'ok', 'ok']);
    expect(mints()).toBe(1);
  });

  it('reuses a cached token until expires_at − 5 min on the FakeClock', async () => {
    fetchMock().mockResolvedValueOnce(minted());
    okPage();
    await list();

    cache.harness.clock.set(new Date(START.getTime() + HOUR - INSTALLATION_TOKEN_EXPIRY_MARGIN_MS - 1));
    okPage();
    await list();
    expect(mints()).toBe(1);

    cache.harness.clock.set(new Date(START.getTime() + HOUR - INSTALLATION_TOKEN_EXPIRY_MARGIN_MS));
    fetchMock().mockResolvedValueOnce(minted('ghs_CANARYcanarySECOND', 2 * HOUR));
    okPage();
    await list();
    expect(mints()).toBe(2);
  });

  it('never lets a cached token leave the module: no getter, no log line, no result field', async () => {
    fetchMock().mockResolvedValueOnce(minted());
    okPage();
    const result = await list();

    expect(Object.getOwnPropertyNames(GithubInstallationTokenCache.prototype).sort()).toEqual(['acquire', 'constructor', 'evict']);
    expect(JSON.stringify(result)).not.toContain(CANARY);
    expect(inspect(cache.harness.tokens, { depth: 10 })).not.toContain(CANARY);
    expect(JSON.stringify(Object.values(cache.harness.logger).map((mock) => mock.mock.calls))).not.toContain(CANARY);
  });
});

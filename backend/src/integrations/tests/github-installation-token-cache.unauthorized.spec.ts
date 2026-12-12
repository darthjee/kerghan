import { replyOnce, unauthorized } from './support/github-builders.js';
import {
  MINT_PATH,
  mintedFor as minted,
  paths,
  useInstallationTokenCache,
} from './support/installation-token-cache-harness.js';
import { fetchCalls, fetchMock } from './support/no-network-guard.js';

describe('GitHub App installation tokens', () => {
  const cache = useInstallationTokenCache();
  const { list, okPage, stored } = cache;

  it('on a 401 with a cached token, evicts it, mints once and retries once', async () => {
    fetchMock().mockResolvedValueOnce(minted());
    okPage();
    await list();

    replyOnce(fetchMock(), unauthorized());
    fetchMock().mockResolvedValueOnce(minted('ghs_CANARYcanaryNEW'));
    okPage();

    expect(await list()).toMatchObject({ kind: 'ok' });
    expect(paths().slice(2)).toEqual(['/installation/repositories', MINT_PATH, '/installation/repositories']);
    expect(fetchCalls()[4].headers.Authorization).toBe('Bearer ghs_CANARYcanaryNEW');
    expect(stored().status).toBe('active');
  });

  it('answers unavailable after the retry also gets a 401, status unchanged', async () => {
    fetchMock().mockResolvedValueOnce(minted());
    okPage();
    await list();

    replyOnce(fetchMock(), unauthorized());
    fetchMock().mockResolvedValueOnce(minted());
    replyOnce(fetchMock(), unauthorized());

    expect(await list()).toEqual({ kind: 'unavailable', reason: 'unexpected' });
    expect(fetchCalls()).toHaveLength(5);
    expect(stored().status).toBe('active');
  });

  it('answers unavailable on a 401 with a freshly minted token, without a retry or a status change', async () => {
    fetchMock().mockResolvedValueOnce(minted());
    replyOnce(fetchMock(), unauthorized());

    expect(await list()).toEqual({ kind: 'unavailable', reason: 'unexpected' });
    expect(fetchCalls()).toHaveLength(2);
    expect(stored()).toMatchObject({ status: 'active', statusReason: null });
    expect(cache.harness.logger.warn).toHaveBeenCalledWith('github app fresh installation token rejected', {
      integrationId: cache.row.id,
      operation: 'list_repositories',
      status: 401,
      result: 'unavailable',
    });
  });
});

import { jsonResponse } from './support/github-builders.js';
import { MINT_PATH, paths, useInstallationTokenCache } from './support/installation-token-cache-harness.js';
import { CANARY } from './support/integrations-github-harness.js';
import { fetchMock } from './support/no-network-guard.js';

describe('GitHub App installation tokens', () => {
  const cache = useInstallationTokenCache();
  const { list, stored } = cache;

  describe('mint failures', () => {
    it.each([
      [404, 'uninstalled'],
      [403, 'suspended'],
    ])('a mint %i sets the integration invalid + %s and answers invalid_credentials', async (status, reason) => {
      fetchMock().mockResolvedValueOnce(jsonResponse(status, { message: `${CANARY}BODY` }));

      expect(await list()).toEqual({ kind: 'invalid_credentials' });
      expect(stored()).toMatchObject({ status: 'invalid', statusReason: reason });
      expect(paths()).toEqual([MINT_PATH]);
    });

    it('an app-JWT 401 leaves the status unchanged and logs at error level', async () => {
      fetchMock().mockResolvedValueOnce(jsonResponse(401, {}));

      expect(await list()).toEqual({ kind: 'unavailable', reason: 'unexpected' });
      expect(stored().status).toBe('active');
      expect(cache.harness.logger.error).toHaveBeenCalledWith('github app jwt rejected on installation token mint', {
        integrationId: cache.row.id,
        operation: 'list_repositories',
        status: 401,
        result: 'unavailable',
      });
    });

    it.each([
      ['5xx', () => jsonResponse(502, {}), { kind: 'unavailable', reason: 'server_error' }],
      ['rate limit', () => jsonResponse(403, {}, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1767229800' }),
        { kind: 'rate_limited', resetAt: new Date(1_767_229_800_000) }],
    ])('a mint %s leaves the status unchanged', async (_name, response, expected) => {
      fetchMock().mockResolvedValueOnce(response());

      expect(await list()).toEqual(expected);
      expect(stored().status).toBe('active');
    });

    it('a mint timeout answers unavailable (timeout)', async () => {
      fetchMock().mockRejectedValueOnce(new DOMException('timed out', 'TimeoutError'));

      expect(await list()).toEqual({ kind: 'unavailable', reason: 'timeout' });
    });
  });
});

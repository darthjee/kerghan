import type { EventEmitter2 } from '@nestjs/event-emitter';
import type { LoggerService } from '../../core/logger.service.js';
import { IntegrationLifecycleService } from '../integration-lifecycle.service.js';
import { mintedFor as minted, mints, useInstallationTokenCache } from './support/installation-token-cache-harness.js';
import { deferred, fetchCalls, fetchMock } from './support/no-network-guard.js';

describe('GitHub App installation tokens', () => {
  const cache = useInstallationTokenCache();
  const { list, okPage } = cache;

  describe('eviction on delete and replace', () => {
    let lifecycle: IntegrationLifecycleService;

    beforeEach(async () => {
      lifecycle = new IntegrationLifecycleService(
        cache.harness.tokens,
        { emitAsync: jest.fn().mockResolvedValue([]) } as unknown as EventEmitter2,
        cache.harness.logger as unknown as LoggerService,
      );
      fetchMock().mockResolvedValueOnce(minted());
      okPage();
      await list();
    });

    it('re-mints after a credential replacement', async () => {
      lifecycle.credentialReplaced(cache.row);
      fetchMock().mockResolvedValueOnce(minted());
      okPage();
      await list();

      expect(mints()).toBe(2);
    });

    it('re-mints after a delete', async () => {
      await lifecycle.deleted(cache.row);
      fetchMock().mockResolvedValueOnce(minted());
      okPage();
      await list();

      expect(mints()).toBe(2);
    });

    it('re-mints after the stored credential changed, even without an eviction', async () => {
      cache.harness.replace(cache.row);
      fetchMock().mockResolvedValueOnce(minted());
      okPage();
      await list();

      expect(mints()).toBe(2);
    });
  });

  it('does not cache a mint in flight across a Replace; the next call mints with the new credential', async () => {
    const mint = deferred<Response>();

    fetchMock().mockImplementationOnce(() => mint.promise);
    okPage();
    const first = list();

    await new Promise(setImmediate);
    cache.harness.replace(cache.row);
    mint.resolve(minted());

    expect(await first).toMatchObject({ kind: 'ok' });

    fetchMock().mockResolvedValueOnce(minted('ghs_CANARYcanaryAFTER'));
    okPage();
    await list();

    expect(mints()).toBe(2);
    expect(fetchCalls()[3].headers.Authorization).toBe('Bearer ghs_CANARYcanaryAFTER');
  });

  it('does not cache a mint in flight across an eviction', async () => {
    const mint = deferred<Response>();

    fetchMock().mockImplementationOnce(() => mint.promise);
    okPage();
    const first = list();

    await new Promise(setImmediate);
    cache.harness.tokens.evict(cache.row.id);
    mint.resolve(minted());
    await first;

    fetchMock().mockResolvedValueOnce(minted());
    okPage();
    await list();

    expect(mints()).toBe(2);
  });
});

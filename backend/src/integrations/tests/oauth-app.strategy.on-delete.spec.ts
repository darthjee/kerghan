import { GithubClientError } from '../github-client.service.js';
import { Secret } from '../secret.js';
import {
  buildStrategy,
  CANARY_CLIENT_SECRET,
  CLIENT_ID,
  OTHER_CLIENT_ID,
  OTHER_TOKEN,
  StrategyHarness,
  useOauthAppStrategy,
  view,
} from './support/oauth-app-strategy-harness.js';

describe('OauthAppStrategy', () => {
  let built: StrategyHarness;

  useOauthAppStrategy((h) => {
    built = h;
  }, () => built);

  describe('onDelete', () => {
    it('revokes this token only, through /applications/{client_id}/token', async () => {
      await built.strategy.onDelete(new Secret({ token: OTHER_TOKEN }), view());

      expect(built.github.revokedTokens).toEqual([OTHER_TOKEN]);
      expect(built.github.revokeCalls[0].clientId).toBe(CLIENT_ID);
      expect(built.github.revokeCalls[0].clientSecret.reveal()).toBe(CANARY_CLIENT_SECRET);
      expect(built.github.totalCallCount).toBe(1);
    });

    it('makes no call for an undecryptable row', async () => {
      await built.strategy.onDelete(null, view());

      expect(built.github.totalCallCount).toBe(0);
    });

    it('skips (and logs) while the type is disabled', async () => {
      const disabled = buildStrategy({ enabled: false });

      await disabled.strategy.onDelete(new Secret({ token: OTHER_TOKEN }), view());

      expect(disabled.github.totalCallCount).toBe(0);
      expect(disabled.logger.info).toHaveBeenCalledWith('oauth app token revocation skipped', expect.objectContaining({
        reason: 'type_disabled',
        integrationUuid: view().uuid,
      }));
    });

    it.each([
      ['a different clientId', { scopes: ['repo'], clientId: OTHER_CLIENT_ID }],
      ['no clientId', { scopes: ['repo'] }],
    ])('skips (and logs) a token issued to %s', async (_label, metadata) => {
      await built.strategy.onDelete(new Secret({ token: OTHER_TOKEN }), view(metadata));

      expect(built.github.totalCallCount).toBe(0);
      expect(built.logger.info).toHaveBeenCalledWith('oauth app token revocation skipped', expect.objectContaining({
        reason: 'client_id_mismatch',
      }));
    });

    it.each([
      ['a 422', { status: 422 }, { githubStatus: 422 }],
      ['a network error', new GithubClientError('network_error'), { reason: 'network_error' }],
      ['an unexpected error', new Error(`boom ${CANARY_CLIENT_SECRET}`), { reason: 'unexpected_error' }],
    ])('swallows a failing revocation (%s), logging safe fields only', async (_label, answer, fields) => {
      built.github.revokeRespondWith(answer);

      await expect(built.strategy.onDelete(new Secret({ token: OTHER_TOKEN }), view())).resolves.toBeUndefined();
      expect(built.logger.warn).toHaveBeenCalledWith('oauth app token revocation failed', {
        type: 'oauth_app',
        integrationUuid: view().uuid,
        ...fields,
      });
    });
  });
});

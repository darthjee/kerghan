import { CANARY_OAUTH_TOKEN, githubUserResponse, oauthExchangeResponse } from './support/fake-github-client.js';
import { CANARY_CODE, expectHttp, INTRUDER, MISSING_UUID, OWNER, rejection } from './support/github-app-flow-helpers.js';
import { CANARY_CLASSIC, CANARY_FRAGMENT } from './support/integrations-harness.js';
import { CANARY_NEW_TOKEN } from './support/oauth-app-e2e.js';
import {
  buildFlow,
  CLIENT_ID,
  connect,
  ENABLED,
  FlowHarness,
  startState,
  useOauthAppFlow,
} from './support/oauth-app-flow-harness.js';
import { ErrorCodes } from '../../core/error-codes.js';
import { Secret } from '../secret.js';

describe('OauthAppFlowService', () => {
  let h: FlowHarness;

  useOauthAppFlow((built) => {
    h = built;
  }, () => h);

  describe('callback', () => {
    it('creates an active row (created) with the hint, login, scopes, clientId and no expiry', async () => {
      const state = await startState(h, { label: 'Work' });

      const result = await h.flow.callback(OWNER, { code: CANARY_CODE, state });

      expect(result.created).toBe(true);
      expect(result.integration).toMatchObject({
        type: 'oauth_app',
        provider: 'github',
        label: 'Work',
        status: 'active',
        githubLogin: 'octocat',
        secretHint: 'gho_…e5f6',
        expiresAt: null,
        metadata: { scopes: ['read:org', 'repo'], clientId: CLIENT_ID },
      });
      expect(h.github.exchangeCalls[0].code.reveal()).toBe(CANARY_CODE);
      expect(h.github.exchangeCalls).toHaveLength(1);
      expect(h.states.rows).toHaveLength(0);
      expect(JSON.stringify(result)).not.toContain(CANARY_FRAGMENT);
    });

    it('replaces the credential (not created) and revokes the previous token', async () => {
      const uuid = await connect(h);
      const state = await startState(h, { integrationId: uuid });
      h.github.exchangeRespondWith(oauthExchangeResponse({ accessToken: new Secret(CANARY_NEW_TOKEN) }));
      h.github.respondWith(githubUserResponse({ login: 'hubot' }));

      const result = await h.flow.callback(OWNER, { code: CANARY_CODE, state });

      expect(result.created).toBe(false);
      expect(result.integration).toMatchObject({ id: uuid, githubLogin: 'hubot', secretHint: 'gho_…n3w4', status: 'active' });
      expect(h.github.revokedTokens).toEqual([CANARY_OAUTH_TOKEN]);
      expect(h.repo.rows).toHaveLength(1);
    });

    it('does not revoke the previous token when GitHub returned the same one', async () => {
      const uuid = await connect(h);
      const state = await startState(h, { integrationId: uuid });

      await h.flow.callback(OWNER, { code: CANARY_CODE, state });

      expect(h.github.revokeCalls).toHaveLength(0);
    });

    it('answers 404 while disabled, without consuming anything', async () => {
      const disabled = buildFlow({ enabled: false });

      expectHttp(await rejection(disabled.flow.callback(OWNER, { code: CANARY_CODE, state: `${MISSING_UUID}.${'A'.repeat(43)}` })), 404);
      expect(disabled.github.totalCallCount).toBe(0);
    });

    it('rejects a replayed state without a GitHub call or a counted failure', async () => {
      const state = await startState(h, { label: 'Work' });
      await h.flow.callback(OWNER, { code: CANARY_CODE, state });
      h.github.reset();

      expectHttp(await rejection(h.flow.callback(OWNER, { code: CANARY_CODE, state })), 400, ErrorCodes.INTEGRATION_REDIRECT_STATE_INVALID);
      expect(h.github.totalCallCount).toBe(0);
      expect(h.guard.state.get(OWNER)?.failedAttempts ?? 0).toBe(0);
    });

    it('rejects another user\'s state the same way', async () => {
      const state = await startState(h, { label: 'Work' });

      expectHttp(await rejection(h.flow.callback(INTRUDER, { code: CANARY_CODE, state })), 400, ErrorCodes.INTEGRATION_REDIRECT_STATE_INVALID);
      expect(h.github.totalCallCount).toBe(0);
    });

    it('makes a single code exchange for two parallel callbacks with one state', async () => {
      const state = await startState(h, { label: 'Work' });

      const results = await Promise.allSettled([
        h.flow.callback(OWNER, { code: CANARY_CODE, state }),
        h.flow.callback(OWNER, { code: CANARY_CODE, state }),
      ]);

      expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
      expect(h.github.exchangeCalls).toHaveLength(1);
    });

    it('answers 404 when the replace target was deleted before the callback', async () => {
      const uuid = await connect(h);
      const state = await startState(h, { integrationId: uuid });
      await h.service.delete(OWNER, uuid);
      h.github.reset();

      expectHttp(await rejection(h.flow.callback(OWNER, { code: CANARY_CODE, state })), 404);
      expect(h.github.totalCallCount).toBe(0);
    });

    it('answers 404 and revokes the new token when the target is deleted during validation', async () => {
      const uuid = await connect(h);
      const state = await startState(h, { integrationId: uuid });
      h.github.exchangeRespondWith(oauthExchangeResponse({ accessToken: new Secret(CANARY_NEW_TOKEN) }));
      jest.spyOn(h.github, 'getUser').mockImplementationOnce(async () => {
        h.repo.rows.splice(0, h.repo.rows.length);
        return githubUserResponse();
      });

      expectHttp(await rejection(h.flow.callback(OWNER, { code: CANARY_CODE, state })), 404);
      expect(h.github.revokedTokens).toEqual([CANARY_NEW_TOKEN]);
    });

    it('answers 423 during the cool-off, without a GitHub call', async () => {
      const state = await startState(h, { label: 'Work' });
      h.guard.state.set(OWNER, { failedAttempts: 3, lockedUntil: new Date(Date.now() + 60000) });

      expectHttp(await rejection(h.flow.callback(OWNER, { code: CANARY_CODE, state })), 423, ErrorCodes.INTEGRATION_CREDENTIAL_LOCKED);
      expect(h.github.totalCallCount).toBe(0);
    });

    it('answers 409 when the label was taken since start, without a GitHub call', async () => {
      const state = await startState(h, { label: 'Work' });
      await connect(h, 'work');

      expectHttp(await rejection(h.flow.callback(OWNER, { code: CANARY_CODE, state })), 409, ErrorCodes.INTEGRATION_LABEL_TAKEN);
      expect(h.github.totalCallCount).toBe(0);
    });

    it('answers 409 and revokes the new token when the label is taken during validation', async () => {
      const state = await startState(h, { label: 'Work' });
      h.github.exchangeRespondWith(oauthExchangeResponse({ accessToken: new Secret(CANARY_NEW_TOKEN) }));
      jest.spyOn(h.github, 'getUser').mockImplementationOnce(async () => {
        await h.service.create(OWNER, { label: 'work', provider: 'github', type: 'pat', credential: { token: CANARY_CLASSIC } });
        return githubUserResponse();
      });

      expectHttp(await rejection(h.flow.callback(OWNER, { code: CANARY_CODE, state })), 409, ErrorCodes.INTEGRATION_LABEL_TAKEN);
      expect(h.github.revokedTokens).toEqual([CANARY_NEW_TOKEN]);
      expect(h.repo.rows.filter((row) => row.type === 'oauth_app')).toHaveLength(0);
    });

    it('answers 409 and revokes the new token when the cap is reached during validation', async () => {
      const capped = buildFlow(ENABLED, 1);
      const state = await startState(capped, { label: 'Work' });
      capped.github.exchangeRespondWith(oauthExchangeResponse({ accessToken: new Secret(CANARY_NEW_TOKEN) }));
      jest.spyOn(capped.github, 'getUser').mockImplementationOnce(async () => {
        await capped.service.create(OWNER, { label: 'Other', provider: 'github', type: 'pat', credential: { token: CANARY_CLASSIC } });
        return githubUserResponse();
      });

      expectHttp(await rejection(capped.flow.callback(OWNER, { code: CANARY_CODE, state })), 409, ErrorCodes.INTEGRATIONS_LIMIT_REACHED);
      expect(capped.github.revokedTokens).toEqual([CANARY_NEW_TOKEN]);
      h = capped;
    });

    it('answers 409 at callback when the cap was reached since start', async () => {
      const capped = buildFlow(ENABLED, 1);
      const state = await startState(capped, { label: 'Second' });
      await connect(capped, 'First');

      expectHttp(await rejection(capped.flow.callback(OWNER, { code: CANARY_CODE, state })), 409, ErrorCodes.INTEGRATIONS_LIMIT_REACHED);
      expect(capped.github.totalCallCount).toBe(0);
      h = capped;
    });

    it.each([
      ['bad_verification_code', () => h.github.exchangeRespondWith(oauthExchangeResponse({ accessToken: null, error: 'bad_verification_code' })), 422, ErrorCodes.INTEGRATION_CREDENTIAL_INVALID, 1],
      ['a 401 on GET /user', () => h.github.respondWith(githubUserResponse({ status: 401, login: null })), 422, ErrorCodes.INTEGRATION_CREDENTIAL_INVALID, 1],
      ['no repo scope', () => h.github.respondWith(githubUserResponse({ oauthScopes: 'gist' })), 422, ErrorCodes.INTEGRATION_INSUFFICIENT_PERMISSIONS, 1],
      ['another exchange error', () => h.github.exchangeRespondWith(oauthExchangeResponse({ accessToken: null, error: 'redirect_uri_mismatch' })), 502, ErrorCodes.GITHUB_UNAVAILABLE, 0],
      ['a rate limit', () => h.github.respondWith(githubUserResponse({ status: 429, login: null, retryAfter: 7 })), 503, ErrorCodes.GITHUB_RATE_LIMITED, 0],
      ['a 5xx', () => h.github.respondWith(githubUserResponse({ status: 502, login: null })), 502, ErrorCodes.GITHUB_UNAVAILABLE, 0],
    ])('maps %s, counting it toward the cool-off only when the spec says so', async (_label, script, status, code, counted) => {
      const state = await startState(h, { label: 'Work' });
      script();

      expectHttp(await rejection(h.flow.callback(OWNER, { code: CANARY_CODE, state })), status, code);
      expect(h.guard.state.get(OWNER)?.failedAttempts ?? 0).toBe(counted);
      expect(h.repo.rows).toHaveLength(0);
    });

    it('revokes the new token when it lacks repo', async () => {
      const state = await startState(h, { label: 'Work' });
      h.github.respondWith(githubUserResponse({ oauthScopes: '' }));

      await rejection(h.flow.callback(OWNER, { code: CANARY_CODE, state }));

      expect(h.github.revokedTokens).toEqual([CANARY_OAUTH_TOKEN]);
    });
  });
});

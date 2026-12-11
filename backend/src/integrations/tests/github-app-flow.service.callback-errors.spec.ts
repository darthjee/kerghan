import {
  appInstallationResponse,
  CANARY_USER_TOKEN,
  githubAppExchangeResponse,
  githubUserResponse,
  installationsPage,
} from './support/fake-github-client.js';
import {
  CANARY_CODE,
  connect,
  entry,
  expectHttp,
  failures,
  INSTALL,
  INTRUDER,
  MISSING_UUID,
  OWNER,
  rejection,
  startState,
  useGithubAppFlow,
} from './support/github-app-flow-helpers.js';
import { buildGithubAppHarness, GithubAppHarness } from './support/github-app-harness.js';
import { enabledGithubAppConfig } from './support/github-app-test-config.js';
import { ErrorCodes } from '../../core/error-codes.js';

describe('GithubAppFlowService', () => {
  let h: GithubAppHarness;

  useGithubAppFlow((built) => {
    h = built;
  }, () => h);

  describe('callback', () => {
    describe('ownership', () => {
      it('rejects a forged installation id (422, counted, no app-JWT call, nothing stored, token revoked)', async () => {
        const state = await startState(h, { label: 'Work' });

        const error = await rejection(h.flow.callback(OWNER, { code: CANARY_CODE, state, installationId: 424242, setupAction: 'install' }));

        expectHttp(error, 422, ErrorCodes.INTEGRATION_INSTALLATION_NOT_ACCESSIBLE);
        expect(h.github.appJwtCallCount).toBe(0);
        expect(h.repo.rows).toHaveLength(0);
        expect(failures(h)).toBe(1);
        expect(h.github.revokedTokens).toEqual([CANARY_USER_TOKEN]);
      });

      it('ignores another app\'s installation in the user\'s list', async () => {
        const state = await startState(h, { label: 'Work' });
        h.github.installationsQueue.push(installationsPage({ installations: [entry(12345678, 'acme', 777)] }));

        expectHttp(await rejection(h.flow.callback(OWNER, { code: CANARY_CODE, state, ...INSTALL })), 422,
          ErrorCodes.INTEGRATION_INSTALLATION_NOT_ACCESSIBLE);
        expect(h.github.appJwtCallCount).toBe(0);
      });

      it('answers the same body for a missing, foreign or other-app installation', async () => {
        const bodies: unknown[] = [];

        for (const installations of [[], [entry(1, 'someone')], [entry(12345678, 'acme', 777)]]) {
          const state = await startState(h, { label: 'Work' });
          h.github.installationsQueue.push(installationsPage({ installations }));
          bodies.push((await rejection(h.flow.callback(OWNER, { code: CANARY_CODE, state, ...INSTALL }))).getResponse());
        }

        expect(bodies[1]).toEqual(bodies[0]);
        expect(bodies[2]).toEqual(bodies[0]);
      });

      it('lets a second user connect the same installation, isolated', async () => {
        await connect(h);
        const state = await startState(h, { label: 'Work' }, INTRUDER);

        expect(await h.flow.callback(INTRUDER, { code: CANARY_CODE, state, ...INSTALL })).toMatchObject({ kind: 'stored', created: true });
        expect(h.repo.rows.map((row) => row.userId)).toEqual([OWNER, INTRUDER]);
      });
    });

    describe('state', () => {
      it.each([
        ['an unknown state', async (): Promise<string> => `${MISSING_UUID}.${'A'.repeat(43)}`],
        ['a replayed state', async (harness: GithubAppHarness): Promise<string> => {
          const state = await startState(harness, { label: 'Once' });
          await harness.flow.callback(OWNER, { code: CANARY_CODE, state, ...INSTALL });
          harness.github.reset();
          return state;
        }],
        ['another user\'s state', async (harness: GithubAppHarness): Promise<string> => startState(harness, { label: 'Work' }, INTRUDER)],
        ['a select state', async (harness: GithubAppHarness): Promise<string> => {
          const state = await startState(harness, { label: 'Work', mode: 'connect' });
          harness.github.installationsQueue.push(installationsPage({ installations: [entry(1, 'a'), entry(2, 'b')] }));
          const result = await harness.flow.callback(OWNER, { code: CANARY_CODE, state });
          harness.github.reset();
          return result.kind === 'selection' ? result.selection.state : '';
        }],
      ])('rejects %s (400, no GitHub call, not counted)', async (_label, make) => {
        const state = await make(h);
        const before = failures(h);

        expectHttp(await rejection(h.flow.callback(OWNER, { code: CANARY_CODE, state })), 400,
          ErrorCodes.INTEGRATION_REDIRECT_STATE_INVALID);
        expect(h.github.totalCallCount).toBe(0);
        expect(failures(h)).toBe(before);
      });

      it('makes a single code exchange for two parallel callbacks with the same state', async () => {
        const state = await startState(h, { label: 'Work' });

        const results = await Promise.allSettled([
          h.flow.callback(OWNER, { code: CANARY_CODE, state, ...INSTALL }),
          h.flow.callback(OWNER, { code: CANARY_CODE, state, ...INSTALL }),
        ]);

        expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
        expect(h.github.exchangeCalls).toHaveLength(1);
      });
    });

    it('answers 404 for a replace target deleted meanwhile', async () => {
      const uuid = await connect(h);
      const state = await startState(h, { integrationId: uuid });
      await h.service.delete(OWNER, uuid);

      expectHttp(await rejection(h.flow.callback(OWNER, { code: CANARY_CODE, state, ...INSTALL })), 404);
      expect(h.github.totalCallCount).toBe(0);
    });

    it('answers 409 when the label was taken meanwhile, and when the cap was reached', async () => {
      const state = await startState(h, { label: 'Work' });
      await connect(h, 'work');

      expectHttp(await rejection(h.flow.callback(OWNER, { code: CANARY_CODE, state, ...INSTALL })), 409,
        ErrorCodes.INTEGRATION_LABEL_TAKEN);

      const capped = buildGithubAppHarness(enabledGithubAppConfig(), { maxPerUser: 1 });
      const cappedState = await startState(capped, { label: 'Second' });
      await connect(capped, 'First');
      expectHttp(await rejection(capped.flow.callback(OWNER, { code: CANARY_CODE, state: cappedState, ...INSTALL })), 409,
        ErrorCodes.INTEGRATIONS_LIMIT_REACHED);
      expect(capped.github.totalCallCount).toBe(0);
    });

    it('answers 423 during the cool-off, without any GitHub call', async () => {
      const state = await startState(h, { label: 'Work' });
      h.guard.state.set(OWNER, { failedAttempts: 3, lockedUntil: new Date(Date.now() + 60000) });

      expectHttp(await rejection(h.flow.callback(OWNER, { code: CANARY_CODE, state, ...INSTALL })), 423);
      expect(h.github.totalCallCount).toBe(0);
    });

    it('answers 404 while disabled', async () => {
      const disabled = buildGithubAppHarness({ enabled: false });

      expectHttp(await rejection(disabled.flow.callback(OWNER, { code: CANARY_CODE, state: `${MISSING_UUID}.${'A'.repeat(43)}` })), 404);
    });

    describe('error mapping', () => {
      it.each([
        ['bad_verification_code', () => h.github.exchangeRespondWith(githubAppExchangeResponse({ accessToken: null, error: 'bad_verification_code' })), 422, ErrorCodes.INTEGRATION_CREDENTIAL_INVALID, 1],
        ['incorrect_client_credentials', () => h.github.exchangeRespondWith(githubAppExchangeResponse({ accessToken: null, error: 'incorrect_client_credentials' })), 502, ErrorCodes.GITHUB_UNAVAILABLE, 0],
        ['GET /user 401', () => h.github.respondWith(githubUserResponse({ status: 401, login: null })), 422, ErrorCodes.INTEGRATION_CREDENTIAL_INVALID, 1],
        ['installations 401', () => h.github.installationsQueue.push(installationsPage({ status: 401, installations: null })), 422, ErrorCodes.INTEGRATION_CREDENTIAL_INVALID, 1],
        ['lookup 404', () => h.github.appInstallationQueue.push(appInstallationResponse({}, { status: 404, installation: null })), 422, ErrorCodes.INTEGRATION_INSTALLATION_NOT_ACCESSIBLE, 1],
        ['another app id', () => h.github.appInstallationQueue.push(appInstallationResponse({ appId: 1 })), 422, ErrorCodes.INTEGRATION_INSTALLATION_NOT_ACCESSIBLE, 1],
        ['missing permissions', () => h.github.appInstallationQueue.push(appInstallationResponse({ permissions: { issues: null, metadata: 'read' } })), 422, ErrorCodes.INTEGRATION_INSUFFICIENT_PERMISSIONS, 1],
        ['suspended', () => h.github.appInstallationQueue.push(appInstallationResponse({ suspended: true })), 422, ErrorCodes.INTEGRATION_INSTALLATION_SUSPENDED, 1],
        ['app-JWT 401', () => h.github.appInstallationQueue.push(appInstallationResponse({}, { status: 401, installation: null })), 502, ErrorCodes.GITHUB_UNAVAILABLE, 0],
        ['rate limit', () => h.github.appInstallationQueue.push(appInstallationResponse({}, { status: 403, installation: null, rateLimitRemaining: 0 })), 503, ErrorCodes.GITHUB_RATE_LIMITED, 0],
      ])('maps %s', async (_label, script, status, code, counted) => {
        const state = await startState(h, { label: 'Work' });
        script();

        expectHttp(await rejection(h.flow.callback(OWNER, { code: CANARY_CODE, state, ...INSTALL })), status, code);
        expect(failures(h)).toBe(counted);
        expect(h.repo.rows).toHaveLength(0);
      });

      it('revokes the user token on every failure after the exchange', async () => {
        const state = await startState(h, { label: 'Work' });
        h.github.appInstallationQueue.push(appInstallationResponse({ suspended: true }));

        await rejection(h.flow.callback(OWNER, { code: CANARY_CODE, state, ...INSTALL }));

        expect(h.github.revokedTokens).toEqual([CANARY_USER_TOKEN]);
      });
    });
  });
});

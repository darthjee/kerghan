import {
  connect,
  expectHttp,
  INTRUDER,
  MISSING_UUID,
  OWNER,
  rejection,
  useGithubAppFlow,
} from './support/github-app-flow-helpers.js';
import { buildGithubAppHarness, GithubAppHarness } from './support/github-app-harness.js';
import { CANARY_APP_CLIENT_SECRET, enabledGithubAppConfig, TEST_APP_CLIENT_ID } from './support/github-app-test-config.js';
import { CANARY_CLASSIC } from './support/integrations-harness.js';
import { ErrorCodes } from '../../core/error-codes.js';

describe('GithubAppFlowService', () => {
  let h: GithubAppHarness;

  useGithubAppFlow((built) => {
    h = built;
  }, () => h);

  describe('start', () => {
    it('answers the installation page URL by default, with no GitHub call', async () => {
      const { redirectUrl } = await h.flow.start(OWNER, { label: 'Work' });

      expect(redirectUrl).toMatch(/^https:\/\/github\.com\/apps\/kerghan-test\/installations\/new\?state=[0-9a-f-]{36}\.[A-Za-z0-9_-]{43}$/);
      expect(h.states.rows[0]).toMatchObject({ userId: OWNER, stage: 'redirect', purpose: 'create', label: 'Work' });
      expect(h.github.totalCallCount).toBe(0);
      expect(redirectUrl).not.toContain(CANARY_APP_CLIENT_SECRET);
    });

    it('answers the authorize URL in connect mode', async () => {
      const { redirectUrl } = await h.flow.start(OWNER, { label: 'Work', mode: 'connect' });
      const url = new URL(redirectUrl);

      expect(redirectUrl.startsWith('https://github.com/login/oauth/authorize?')).toBe(true);
      expect(url.searchParams.get('client_id')).toBe(TEST_APP_CLIENT_ID);
      expect(url.searchParams.get('state')).toBe(`${h.states.rows[0].uuid}.${url.searchParams.get('state')?.split('.')[1]}`);
      expect(url.searchParams.has('scope')).toBe(false);
      expect(url.searchParams.has('code_challenge')).toBe(false);
    });

    it.each(['install', 'connect'] as const)('starts a replace for an owned github_app row (%s)', async (mode) => {
      const uuid = await connect(h);

      await h.flow.start(OWNER, { integrationId: uuid, mode });

      expect(h.states.rows[0]).toMatchObject({ purpose: 'replace', integrationUuid: uuid, label: null });
      expect(h.github.totalCallCount).toBe(0);
    });

    it.each([
      ['both', { label: 'Work', integrationId: MISSING_UUID }],
      ['neither', {}],
    ])('rejects %s of label and integrationId', async (_label, body) => {
      expectHttp(await rejection(h.flow.start(OWNER, body)), 400, ErrorCodes.VALIDATION_FAILED);
      expect(h.states.rows).toHaveLength(0);
    });

    it('answers 404 while disabled', async () => {
      const disabled = buildGithubAppHarness({ enabled: false });

      expectHttp(await rejection(disabled.flow.start(OWNER, { label: 'Work' })), 404);
      expect(disabled.states.rows).toHaveLength(0);
    });

    it.each([
      ['missing', async (): Promise<string> => MISSING_UUID],
      ['foreign', async (harness: GithubAppHarness): Promise<string> => connect(harness)],
    ])('answers 404 for a %s target, even while locked out', async (_label, target) => {
      const uuid = await target(h);
      h.guard.state.set(INTRUDER, { failedAttempts: 3, lockedUntil: new Date(Date.now() + 60000) });

      expectHttp(await rejection(h.flow.start(INTRUDER, { integrationId: uuid })), 404);
      expect(h.states.rows).toHaveLength(0);
    });

    it('rejects a non-github_app target', async () => {
      const pat = await h.service.create(OWNER, { label: 'Pat', provider: 'github', type: 'pat', credential: { token: CANARY_CLASSIC } });

      expectHttp(await rejection(h.flow.start(OWNER, { integrationId: pat.id })), 400, ErrorCodes.INTEGRATION_FLOW_UNSUPPORTED);
    });

    it('answers 423 during the cool-off', async () => {
      h.guard.state.set(OWNER, { failedAttempts: 3, lockedUntil: new Date(Date.now() + 60000) });

      expectHttp(await rejection(h.flow.start(OWNER, { label: 'Work' })), 423, ErrorCodes.INTEGRATION_CREDENTIAL_LOCKED);
      expect(h.states.rows).toHaveLength(0);
    });

    it('answers 409 when the cap is reached, and for a duplicate label', async () => {
      const capped = buildGithubAppHarness(enabledGithubAppConfig(), { maxPerUser: 1 });
      await connect(capped, 'First');

      expectHttp(await rejection(capped.flow.start(OWNER, { label: 'Second' })), 409, ErrorCodes.INTEGRATIONS_LIMIT_REACHED);
      await connect(h, 'Work');
      expectHttp(await rejection(h.flow.start(OWNER, { label: 'WORK' })), 409, ErrorCodes.INTEGRATION_LABEL_TAKEN);
      expect(h.github.totalCallCount).toBe(0);
    });

    it('purges expired rows and keeps at most 5 pending rows per user', async () => {
      for (const label of ['a', 'b', 'c', 'd', 'e', 'f']) {
        await h.flow.start(OWNER, { label });
      }

      expect(h.states.rows.map((row) => row.label)).toEqual(['b', 'c', 'd', 'e', 'f']);
    });
  });
});

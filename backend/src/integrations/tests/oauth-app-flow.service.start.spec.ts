import { createHash } from 'node:crypto';
import { expectHttp, INTRUDER, MISSING_UUID, OWNER, rejection } from './support/github-app-flow-helpers.js';
import { CANARY_CLASSIC } from './support/integrations-harness.js';
import {
  buildFlow,
  CALLBACK_URL,
  CANARY_CLIENT_SECRET,
  CLIENT_ID,
  connect,
  ENABLED,
  FlowHarness,
  useOauthAppFlow,
} from './support/oauth-app-flow-harness.js';
import { ErrorCodes } from '../../core/error-codes.js';

describe('OauthAppFlowService', () => {
  let h: FlowHarness;

  useOauthAppFlow((built) => {
    h = built;
  }, () => h);

  describe('start', () => {
    it('answers the authorize URL with every parameter, and a challenge matching the stored verifier', async () => {
      const { authorizeUrl } = await h.flow.start(OWNER, { label: 'Work' });
      const url = new URL(authorizeUrl);

      expect(authorizeUrl.startsWith('https://github.com/login/oauth/authorize?')).toBe(true);
      expect(Object.fromEntries(url.searchParams)).toEqual({
        client_id: CLIENT_ID,
        redirect_uri: CALLBACK_URL,
        scope: 'repo',
        state: expect.stringMatching(/^[0-9a-f-]{36}\.[A-Za-z0-9_-]{43}$/),
        code_challenge: createHash('sha256').update(h.states.rows[0].codeVerifier).digest('base64url'),
        code_challenge_method: 'S256',
        allow_signup: 'false',
        prompt: 'select_account',
      });
      expect(authorizeUrl).not.toContain(CANARY_CLIENT_SECRET);
      expect(h.states.rows[0]).toMatchObject({ userId: OWNER, purpose: 'create', label: 'Work' });
      expect(h.github.totalCallCount).toBe(0);
    });

    it('starts a replace for an owned oauth_app row', async () => {
      const uuid = await connect(h);

      await h.flow.start(OWNER, { integrationId: uuid });

      expect(h.states.rows[0]).toMatchObject({ purpose: 'replace', integrationUuid: uuid, label: null });
      expect(h.github.totalCallCount).toBe(0);
    });

    it.each([
      ['both', { label: 'Work', integrationId: MISSING_UUID }],
      ['neither', {}],
      ['null for both', { label: null, integrationId: null }],
    ])('rejects %s of label and integrationId', async (_label, body) => {
      expectHttp(await rejection(h.flow.start(OWNER, body)), 400, ErrorCodes.VALIDATION_FAILED);
      expect(h.states.rows).toHaveLength(0);
    });

    it('answers 404 while disabled', async () => {
      const disabled = buildFlow({ enabled: false });

      expectHttp(await rejection(disabled.flow.start(OWNER, { label: 'Work' })), 404);
      expect(disabled.states.rows).toHaveLength(0);
    });

    it.each([
      ['missing', async (): Promise<string> => MISSING_UUID],
      ['foreign', async (harness: FlowHarness): Promise<string> => connect(harness)],
    ])('answers 404 for a %s target, even while locked out', async (_label, target) => {
      const uuid = await target(h);
      h.guard.state.set(INTRUDER, { failedAttempts: 3, lockedUntil: new Date(Date.now() + 60000) });

      expectHttp(await rejection(h.flow.start(INTRUDER, { integrationId: uuid })), 404);
      expect(h.states.rows).toHaveLength(0);
    });

    it('rejects a non-oauth_app target', async () => {
      const pat = await h.service.create(OWNER, { label: 'Pat', provider: 'github', type: 'pat', credential: { token: CANARY_CLASSIC } });

      expectHttp(await rejection(h.flow.start(OWNER, { integrationId: pat.id })), 400, ErrorCodes.INTEGRATION_FLOW_UNSUPPORTED);
    });

    it('answers 423 during the cool-off', async () => {
      h.guard.state.set(OWNER, { failedAttempts: 3, lockedUntil: new Date(Date.now() + 60000) });

      expectHttp(await rejection(h.flow.start(OWNER, { label: 'Work' })), 423, ErrorCodes.INTEGRATION_CREDENTIAL_LOCKED);
      expect(h.states.rows).toHaveLength(0);
    });

    it('answers 409 when the cap is reached', async () => {
      const capped = buildFlow(ENABLED, 1);
      await connect(capped, 'First');

      expectHttp(await rejection(capped.flow.start(OWNER, { label: 'Second' })), 409, ErrorCodes.INTEGRATIONS_LIMIT_REACHED);
      expect(capped.github.totalCallCount).toBe(0);
    });

    it('answers 409 for a duplicate label (case-insensitive)', async () => {
      await connect(h, 'Work');

      expectHttp(await rejection(h.flow.start(OWNER, { label: 'WORK' })), 409, ErrorCodes.INTEGRATION_LABEL_TAKEN);
    });
  });
});

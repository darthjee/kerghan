import {
  appInstallationResponse,
  CANARY_USER_TOKEN,
  installationsPage,
} from './support/fake-github-client.js';
import {
  CANARY_CODE,
  connect,
  entry,
  expectHttp,
  failures,
  INSTALL,
  OWNER,
  rejection,
  startState,
  useGithubAppFlow,
} from './support/github-app-flow-helpers.js';
import { GithubAppHarness } from './support/github-app-harness.js';
import { CANARY_FRAGMENT } from './support/integrations-harness.js';
import { ErrorCodes } from '../../core/error-codes.js';
import { pickInstallation } from '../types/github-app/github-app-flow.service.js';

describe('GithubAppFlowService', () => {
  let h: GithubAppHarness;

  useGithubAppFlow((built) => {
    h = built;
  }, () => h);

  describe('callback', () => {
    it('creates an active row (201) from an install, and revokes the user token', async () => {
      const state = await startState(h, { label: 'Work' });

      const result = await h.flow.callback(OWNER, { code: CANARY_CODE, state, ...INSTALL });

      expect(result.kind).toBe('stored');
      expect(result).toMatchObject({
        created: true,
        integration: {
          type: 'github_app',
          label: 'Work',
          status: 'active',
          githubLogin: 'acme',
          secretHint: 'installation …5678',
          expiresAt: null,
          metadata: {
            installationId: 12345678,
            appId: 123456,
            accountLogin: 'acme',
            accountType: 'Organization',
            repositorySelection: 'selected',
            permissions: { issues: 'read', metadata: 'read' },
            verifiedBy: 'octocat',
          },
        },
      });
      expect(h.github.revokedTokens).toEqual([CANARY_USER_TOKEN]);
      expect(h.states.rows).toHaveLength(0);
      expect(JSON.stringify(result)).not.toContain(CANARY_FRAGMENT);
      expect(JSON.stringify(h.repo.rows[0].secretCiphertext)).not.toContain('12345678');
    });

    it('accepts update as the setup action', async () => {
      const state = await startState(h, { label: 'Work' });

      expect((await h.flow.callback(OWNER, { code: CANARY_CODE, state, installationId: 12345678, setupAction: 'update' })).kind)
        .toBe('stored');
    });

    it('replaces (200) without any call about the previous installation', async () => {
      const uuid = await connect(h);
      const state = await startState(h, { integrationId: uuid });
      h.github.installationsQueue.push(installationsPage({ installations: [entry(999, 'octocat')] }));
      h.github.appInstallationQueue.push(appInstallationResponse({ installationId: 999, accountLogin: 'octocat', accountType: 'User' }));

      const result = await h.flow.callback(OWNER, { code: CANARY_CODE, state, installationId: 999, setupAction: 'install' });

      expect(result).toMatchObject({ kind: 'stored', created: false, integration: { id: uuid, githubLogin: 'octocat', secretHint: 'installation …999' } });
      expect(h.github.appInstallationCalls.map((call) => call.installationId)).toEqual([999]);
      expect(h.repo.rows).toHaveLength(1);
    });

    it('stores the only installation in connect mode', async () => {
      const state = await startState(h, { label: 'Work', mode: 'connect' });

      expect(await h.flow.callback(OWNER, { code: CANARY_CODE, state })).toMatchObject({ kind: 'stored', created: true });
    });

    it('answers a sorted, filtered selection in connect mode, with a select row, and no reset nor failure', async () => {
      h.guard.state.set(OWNER, { failedAttempts: 2, lockedUntil: null });
      const state = await startState(h, { label: 'Work', mode: 'connect' });
      h.github.installationsQueue.push(installationsPage({
        installations: [entry(3, 'zeta'), entry(1, 'octocat'), entry(2, 'Acme'), entry(4, 'other-app', 777)],
      }));

      const result = await h.flow.callback(OWNER, { code: CANARY_CODE, state });

      expect(result.kind).toBe('selection');
      if (result.kind !== 'selection') {
        return;
      }
      expect(result.selection.installations).toEqual([
        { installationId: 2, accountLogin: 'Acme', accountType: 'Organization' },
        { installationId: 1, accountLogin: 'octocat', accountType: 'User' },
        { installationId: 3, accountLogin: 'zeta', accountType: 'Organization' },
      ]);
      expect(result.selection.state).toMatch(/^[0-9a-f-]{36}\.[A-Za-z0-9_-]{43}$/);
      expect(h.states.rows).toEqual([expect.objectContaining({
        stage: 'select', purpose: 'create', label: 'Work', candidateInstallationIds: [2, 1, 3], verifiedBy: 'octocat',
      })]);
      expect(h.repo.rows).toHaveLength(0);
      expect(h.github.appJwtCallCount).toBe(0);
      expect(h.github.revokedTokens).toEqual([CANARY_USER_TOKEN]);
      expect(failures(h)).toBe(2);
    });

    it('caps the selection at 100', async () => {
      const state = await startState(h, { label: 'Work', mode: 'connect' });
      const many = Array.from({ length: 120 }, (_, index) => entry(index + 1, `acct-${String(index).padStart(3, '0')}`));
      h.github.installationsQueue.push(installationsPage({ installations: many }));

      const result = await h.flow.callback(OWNER, { code: CANARY_CODE, state });

      expect(result.kind === 'selection' && result.selection.installations).toHaveLength(100);
      expect(h.states.rows[0].candidateInstallationIds).toHaveLength(100);
    });

    it('answers 422 (counted) in connect mode without any installation', async () => {
      const state = await startState(h, { label: 'Work', mode: 'connect' });
      h.github.installationsQueue.push(installationsPage({ installations: [entry(5, 'acme', 777)] }));

      expectHttp(await rejection(h.flow.callback(OWNER, { code: CANARY_CODE, state })), 422,
        ErrorCodes.INTEGRATION_INSTALLATION_NOT_ACCESSIBLE);
      expect(failures(h)).toBe(1);
    });
  });

  describe('pickInstallation', () => {
    it('answers null for several installations without a claim', () => {
      expect(pickInstallation([entry(1, 'a'), entry(2, 'b')], undefined)).toBeNull();
    });
  });
});

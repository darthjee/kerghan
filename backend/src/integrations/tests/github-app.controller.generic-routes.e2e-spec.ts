import { call, createIntegration, useIntegrationsTestApp } from './support/build-integrations-test-app.js';
import { appInstallationResponse } from './support/fake-github-client.js';
import {
  CALLBACK,
  CANARY_CODE,
  CANARY_STATE,
  connect,
  post,
  SELECT,
  START,
  useGithubAppLeakChecks,
} from './support/github-app-e2e.js';
import { CANARY_FINE } from './support/integrations-harness.js';
import { expectErrorBody } from '../../auth/tests/support/error-body.js';
import { ErrorCodes } from '../../core/error-codes.js';

describe('GithubAppController (e2e), type enabled, generic routes and access', () => {
  const { ctx, spies } = useIntegrationsTestApp({ githubApp: true });
  useGithubAppLeakChecks(ctx, spies);

  describe('generic routes', () => {
    it('reject creating a github_app integration from a pasted credential', async () => {
      expectErrorBody(await createIntegration(ctx, ctx.owner, { type: 'github_app', credential: { installationId: 1 } }), {
        status: 400, code: ErrorCodes.INTEGRATION_FLOW_UNSUPPORTED,
      });
    });

    it('reject replacing a github_app credential by paste', async () => {
      const id = await connect(ctx);

      expectErrorBody(await call(ctx.app, 'post', `/integrations/${id}/credential.json`, ctx.owner).send({ credential: { token: CANARY_FINE } }), {
        status: 400, code: ErrorCodes.INTEGRATION_FLOW_UNSUPPORTED,
      });
    });

    it('tests a github_app row, keeping verifiedBy', async () => {
      const id = await connect(ctx);
      ctx.repo.rows[0].lastTestedAt = null;
      ctx.github.appInstallationQueue.push(appInstallationResponse({ accountLogin: 'acme-renamed' }));

      const response = await call(ctx.app, 'post', `/integrations/${id}/test.json`, ctx.owner).expect(200);

      expect(response.body).toMatchObject({ status: 'active', githubLogin: 'acme-renamed', metadata: { verifiedBy: 'octocat' } });
    });

    it('deletes a github_app row without any GitHub call', async () => {
      const id = await connect(ctx);

      await call(ctx.app, 'delete', `/integrations/${id}.json`, ctx.owner).expect(204);

      expect(ctx.repo.rows).toHaveLength(0);
      expect(ctx.github.totalCallCount).toBe(0);
    });
  });

  describe('access, caching and CSRF', () => {
    it.each([[START], [CALLBACK], [SELECT]])('answers 401 to an unauthenticated POST %s', async (path) => {
      expectErrorBody(await call(ctx.app, 'post', path).send({}), { status: 401, code: 'UNAUTHORIZED' });
    });

    it.each([
      [START, { label: 'Work' }, 200],
      [CALLBACK, { code: CANARY_CODE, state: CANARY_STATE }, 400],
      [SELECT, { state: CANARY_STATE, installationId: 1 }, 400],
    ])('marks POST %s as never cached', async (path, body, status) => {
      const response = await post(ctx, path, ctx.owner, body).expect(status);

      expect(response.headers['x-skip-cache']).toBe('true');
      expect(response.headers['cache-control']).toBe('no-store');
    });

    it.each([
      [START, { label: 'Work' }],
      [CALLBACK, { code: CANARY_CODE, state: CANARY_STATE }],
      [SELECT, { state: CANARY_STATE, installationId: 1 }],
    ])('rejects a cross-site POST %s with 403', async (path, body) => {
      const response = await post(ctx, path, ctx.owner, body).set({ 'Sec-Fetch-Site': 'cross-site', Origin: 'https://evil.example' });

      expectErrorBody(response, { status: 403, code: ErrorCodes.FORBIDDEN });
      expect(ctx.githubAppStates.rows).toHaveLength(0);
      expect(ctx.github.totalCallCount).toBe(0);
    });
  });
});

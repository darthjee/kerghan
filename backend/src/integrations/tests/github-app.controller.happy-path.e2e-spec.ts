import {
  call,
  expectSafeBody,
  useIntegrationsTestApp,
} from './support/build-integrations-test-app.js';
import {
  appInstallationResponse,
  CANARY_USER_TOKEN,
  installationsPage,
} from './support/fake-github-client.js';
import {
  CALLBACK,
  CANARY_CODE,
  connect,
  expectNoSecrets,
  INSTALL,
  post,
  SELECT,
  START,
  startState,
  useGithubAppLeakChecks,
} from './support/github-app-e2e.js';
import { entry } from './support/github-app-flow-helpers.js';
import { CANARY_APP_CLIENT_SECRET, TEST_APP_CLIENT_ID } from './support/github-app-test-config.js';

describe('GithubAppController (e2e), type enabled, happy path', () => {
  const { ctx, spies } = useIntegrationsTestApp({ githubApp: true });
  useGithubAppLeakChecks(ctx, spies);

  it('lists github_app in types.json', async () => {
    const response = await call(ctx.app, 'post', '/integrations/types.json', ctx.owner).expect(200);

    expect(response.body.types).toContainEqual({ type: 'github_app', flows: { credentialPaste: false, redirect: true } });
  });

  it('answers the installation page URL (install, the default), without a GitHub call', async () => {
    const response = await post(ctx, START, ctx.owner, { label: 'Work' }).expect(200);

    expect(Object.keys(response.body)).toEqual(['redirectUrl']);
    expect(response.body.redirectUrl).toMatch(/^https:\/\/github\.com\/apps\/[a-z0-9-]+\/installations\/new\?/);
    expect(ctx.github.totalCallCount).toBe(0);
    expectNoSecrets(response);
  });

  it('answers the authorize URL in connect mode', async () => {
    const response = await post(ctx, START, ctx.owner, { label: 'Work', mode: 'connect' }).expect(200);
    const url = new URL(response.body.redirectUrl);

    expect(response.body.redirectUrl.startsWith('https://github.com/login/oauth/authorize?')).toBe(true);
    expect(url.searchParams.get('client_id')).toBe(TEST_APP_CLIENT_ID);
    expect(url.searchParams.get('redirect_uri')).toBe('https://kerghan.example.com/integrations/github_app/callback');
    expect(response.body.redirectUrl).not.toContain(CANARY_APP_CLIENT_SECRET);
  });

  it('creates an active integration on an install callback (201), revoking the user token', async () => {
    const state = await startState(ctx, { label: 'Work' });

    const response = await post(ctx, CALLBACK, ctx.owner, { code: CANARY_CODE, state, ...INSTALL }).expect(201);

    expect(response.body).toMatchObject({
      type: 'github_app',
      provider: 'github',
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
    });
    expect(ctx.github.revokedTokens).toEqual([CANARY_USER_TOKEN]);
    expect(ctx.github.revokeCalls[0].clientId).toBe(TEST_APP_CLIENT_ID);
    expect(ctx.github.exchangeCalls[0].codeVerifier).toBeUndefined();
    expectSafeBody(response.body);
    expectNoSecrets(response);
  });

  it('replaces on callback (200), without any call about the previous installation', async () => {
    const id = await connect(ctx);
    const state = await startState(ctx, { integrationId: id });

    const response = await post(ctx, CALLBACK, ctx.owner, { code: CANARY_CODE, state, ...INSTALL }).expect(200);

    expect(response.body).toMatchObject({ id, status: 'active' });
    expect(ctx.github.revokedTokens).toEqual([CANARY_USER_TOKEN]);
    expect(ctx.repo.rows).toHaveLength(1);
  });

  it('answers a selection (200) in connect mode, then select stores the choice (201)', async () => {
    const state = await startState(ctx, { label: 'Work', mode: 'connect' });
    ctx.github.installationsQueue.push(installationsPage({
      installations: [entry(23456789, 'octocat'), entry(12345678, 'acme'), entry(5, 'other', 777)],
    }));

    const selection = await post(ctx, CALLBACK, ctx.owner, { code: CANARY_CODE, state }).expect(200);

    expect(selection.body).toEqual({
      selection: {
        state: expect.stringMatching(/^[0-9a-f-]{36}\.[A-Za-z0-9_-]{43}$/),
        installations: [
          { installationId: 12345678, accountLogin: 'acme', accountType: 'Organization' },
          { installationId: 23456789, accountLogin: 'octocat', accountType: 'User' },
        ],
      },
    });
    expect(ctx.repo.rows).toHaveLength(0);

    ctx.github.appInstallationQueue.push(appInstallationResponse({ installationId: 23456789, accountLogin: 'octocat', accountType: 'User' }));
    const stored = await post(ctx, SELECT, ctx.owner, { state: selection.body.selection.state, installationId: 23456789 }).expect(201);

    expect(stored.body).toMatchObject({ githubLogin: 'octocat', secretHint: 'installation …6789', metadata: { verifiedBy: 'octocat' } });
    await post(ctx, SELECT, ctx.owner, { state: selection.body.selection.state, installationId: 23456789 }).expect(400);
  });
});

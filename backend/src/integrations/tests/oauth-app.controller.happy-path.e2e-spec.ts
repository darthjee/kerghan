import {
  call,
  CANARY_OAUTH_CLIENT_SECRET,
  expectSafeBody,
  TEST_OAUTH_CALLBACK_URL,
  TEST_OAUTH_CLIENT_ID,
  useIntegrationsTestApp,
} from './support/build-integrations-test-app.js';
import { CANARY_OAUTH_TOKEN, oauthExchangeResponse } from './support/fake-github-client.js';
import {
  callback,
  CANARY_CODE,
  CANARY_NEW_TOKEN,
  connect,
  expectNoCanary,
  start,
  startState,
  useOauthAppLeakChecks,
} from './support/oauth-app-e2e.js';
import { expectErrorBody } from '../../auth/tests/support/error-body.js';
import { Secret } from '../secret.js';

describe('OauthAppController (e2e), type enabled, happy path', () => {
  const { ctx } = useIntegrationsTestApp({ oauthApp: true });
  useOauthAppLeakChecks(ctx);

  it('lists oauth_app in types.json, after pat', async () => {
    const response = await call(ctx.app, 'post', '/integrations/types.json', ctx.owner).expect(200);

    expect(response.body.types).toEqual([
      { type: 'pat', flows: { credentialPaste: true, redirect: false } },
      { type: 'oauth_app', flows: { credentialPaste: false, redirect: true } },
    ]);
  });

  it('starts a create flow and answers the authorize URL, without a GitHub call', async () => {
    const response = await start(ctx, ctx.owner, { label: 'Work' }).expect(200);
    const url = new URL(response.body.authorizeUrl);

    expect(Object.keys(response.body)).toEqual(['authorizeUrl']);
    expect(response.body.authorizeUrl.startsWith('https://github.com/login/oauth/authorize?')).toBe(true);
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: TEST_OAUTH_CLIENT_ID,
      redirect_uri: TEST_OAUTH_CALLBACK_URL,
      scope: 'repo',
      code_challenge_method: 'S256',
      allow_signup: 'false',
      prompt: 'select_account',
    });
    expect(ctx.github.totalCallCount).toBe(0);
    expectNoCanary(response);
  });

  it('creates an active integration on callback (201)', async () => {
    const state = await startState(ctx, { label: 'Work' });

    const response = await callback(ctx, ctx.owner, { code: CANARY_CODE, state }).expect(201);

    expect(response.body).toMatchObject({
      type: 'oauth_app',
      provider: 'github',
      label: 'Work',
      status: 'active',
      statusReason: null,
      githubLogin: 'octocat',
      secretHint: 'gho_…e5f6',
      expiresAt: null,
      metadata: { scopes: ['read:org', 'repo'], clientId: TEST_OAUTH_CLIENT_ID },
      lastTestResult: 'success',
    });
    expect(ctx.github.exchangeCalls[0].redirectUri).toBe(TEST_OAUTH_CALLBACK_URL);
    expect(ctx.github.exchangeCalls[0].clientSecret.reveal()).toBe(CANARY_OAUTH_CLIENT_SECRET);
    expectSafeBody(response.body);
  });

  it('replaces the credential on callback (200) and revokes the previous token', async () => {
    const id = await connect(ctx);
    const state = await startState(ctx, { integrationId: id });
    ctx.github.exchangeRespondWith(oauthExchangeResponse({ accessToken: new Secret(CANARY_NEW_TOKEN) }));

    const response = await callback(ctx, ctx.owner, { code: CANARY_CODE, state }).expect(200);

    expect(response.body).toMatchObject({ id, status: 'active', secretHint: 'gho_…n3w4' });
    expect(ctx.github.revokedTokens).toEqual([CANARY_OAUTH_TOKEN]);
    expect(ctx.github.revokeCalls[0].clientId).toBe(TEST_OAUTH_CLIENT_ID);
    expectSafeBody(response.body);
  });

  it('matches the literal oauth_app paths, not the generic :uuid routes', async () => {
    await start(ctx, ctx.owner, { label: 'Work' }).expect(200);
    expectErrorBody(await call(ctx.app, 'post', '/integrations/oauth_app/show.json', ctx.owner).send({}), {
      status: 404,
      code: 'NOT_FOUND',
      message: 'Integration not found',
    });
  });
});

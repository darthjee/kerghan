import { createIntegration, useIntegrationsTestApp } from './support/build-integrations-test-app.js';
import {
  appInstallationResponse,
  CANARY_USER_TOKEN,
  githubAppExchangeResponse,
  installationTokenResponse,
} from './support/fake-github-client.js';
import {
  CALLBACK,
  CANARY_CODE,
  CANARY_STATE,
  connect,
  expectNoSecrets,
  failuresOf,
  INSTALL,
  post,
  resetGithub,
  START,
  startState,
  useGithubAppLeakChecks,
} from './support/github-app-e2e.js';
import { expectErrorBody } from '../../auth/tests/support/error-body.js';
import { ErrorCodes } from '../../core/error-codes.js';

describe('GithubAppController (e2e), type enabled, checks', () => {
  const { ctx, spies } = useIntegrationsTestApp({ githubApp: true });
  useGithubAppLeakChecks(ctx, spies);

  it('answers 404 for another user\'s integrationId, and for an admin', async () => {
    const id = await connect(ctx);

    expectErrorBody(await post(ctx, START, ctx.intruder, { integrationId: id }), { status: 404, code: 'NOT_FOUND' });
    expectErrorBody(await post(ctx, START, ctx.admin, { integrationId: id }), { status: 404, code: 'NOT_FOUND' });
  });

  it('answers 400 INTEGRATION_FLOW_UNSUPPORTED for a pat target', async () => {
    const pat = await createIntegration(ctx, ctx.owner, { label: 'Pat' });

    expectErrorBody(await post(ctx, START, ctx.owner, { integrationId: pat.body.id }), {
      status: 400, code: ErrorCodes.INTEGRATION_FLOW_UNSUPPORTED,
    });
  });

  it('answers 423 during the cool-off and 409 on a duplicate label', async () => {
    await connect(ctx, 'Work');

    expectErrorBody(await post(ctx, START, ctx.owner, { label: 'work' }), { status: 409, code: ErrorCodes.INTEGRATION_LABEL_TAKEN });
    ctx.guard.state.set(ctx.userRepo.rows[0].id, { failedAttempts: 3, lockedUntil: new Date(Date.now() + 60000) });
    expectErrorBody(await post(ctx, START, ctx.owner, { label: 'New' }), { status: 423, code: ErrorCodes.INTEGRATION_CREDENTIAL_LOCKED });
  });

  it('rejects a forged installation_id (422), counted, with no app-JWT call and nothing stored', async () => {
    const state = await startState(ctx, { label: 'Work' });

    const response = await post(ctx, CALLBACK, ctx.owner, { code: CANARY_CODE, state, installationId: 999, setupAction: 'install' });

    expectErrorBody(response, { status: 422, code: ErrorCodes.INTEGRATION_INSTALLATION_NOT_ACCESSIBLE });
    expect(failuresOf(ctx)).toBe(1);
    expect(ctx.github.appJwtCallCount).toBe(0);
    expect(ctx.repo.rows).toHaveLength(0);
    expect(ctx.github.revokedTokens).toEqual([CANARY_USER_TOKEN]);
  });

  it('locks the user out after repeated forged ids (423)', async () => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const state = await startState(ctx, { label: 'Work' });
      await post(ctx, CALLBACK, ctx.owner, { code: CANARY_CODE, state, installationId: 999 + attempt, setupAction: 'install' })
        .expect(422);
    }

    expectErrorBody(await post(ctx, START, ctx.owner, { label: 'Work' }), { status: 423, code: ErrorCodes.INTEGRATION_CREDENTIAL_LOCKED });
  });

  it('answers the same 400 to a replay, a select state on callback and another user\'s state, without GitHub calls', async () => {
    const state = await startState(ctx, { label: 'Work' });
    await post(ctx, CALLBACK, ctx.owner, { code: CANARY_CODE, state, ...INSTALL }).expect(201);
    resetGithub(ctx);
    const foreign = await startState(ctx, { label: 'Other' }, ctx.intruder);

    for (const value of [state, foreign, CANARY_STATE]) {
      const response = await post(ctx, CALLBACK, ctx.owner, { code: CANARY_CODE, state: value });

      expectErrorBody(response, { status: 400, code: ErrorCodes.INTEGRATION_REDIRECT_STATE_INVALID });
      expectNoSecrets(response);
    }

    expect(ctx.github.totalCallCount).toBe(0);
    expect(failuresOf(ctx)).toBe(0);
  });

  it('makes a single code exchange for two parallel callbacks with one state', async () => {
    const state = await startState(ctx, { label: 'Work' });

    const responses = await Promise.all([
      post(ctx, CALLBACK, ctx.owner, { code: CANARY_CODE, state, ...INSTALL }),
      post(ctx, CALLBACK, ctx.owner, { code: CANARY_CODE, state, ...INSTALL }),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 400]);
    expect(ctx.github.exchangeCalls).toHaveLength(1);
  });

  it.each([
    ['suspended', () => ctx.github.appInstallationQueue.push(appInstallationResponse({ suspended: true })), 422, ErrorCodes.INTEGRATION_INSTALLATION_SUSPENDED],
    ['insufficient permissions', () => ctx.github.appInstallationQueue.push(appInstallationResponse({ permissions: { issues: 'read', metadata: null } })), 422, ErrorCodes.INTEGRATION_INSUFFICIENT_PERMISSIONS],
    ['bad code', () => ctx.github.exchangeRespondWith(githubAppExchangeResponse({ accessToken: null, error: 'bad_verification_code' })), 422, ErrorCodes.INTEGRATION_CREDENTIAL_INVALID],
    ['app misconfiguration', () => ctx.github.tokenQueue.push(installationTokenResponse({ status: 401 })), 502, ErrorCodes.GITHUB_UNAVAILABLE],
  ])('maps %s', async (_label, script, status, code) => {
    const state = await startState(ctx, { label: 'Work' });
    script();

    const response = await post(ctx, CALLBACK, ctx.owner, { code: CANARY_CODE, state, ...INSTALL });

    expectErrorBody(response, { status, code });
    expectNoSecrets(response);
  });

  it('answers a rate limit with 503 GITHUB_RATE_LIMITED and Retry-After', async () => {
    const state = await startState(ctx, { label: 'Work' });
    ctx.github.appInstallationQueue.push(appInstallationResponse({}, { status: 403, installation: null, retryAfter: 61 }));

    const response = await post(ctx, CALLBACK, ctx.owner, { code: CANARY_CODE, state, ...INSTALL });

    expectErrorBody(response, { status: 503, code: ErrorCodes.GITHUB_RATE_LIMITED });
    expect(response.headers['retry-after']).toBe('61');
  });
});

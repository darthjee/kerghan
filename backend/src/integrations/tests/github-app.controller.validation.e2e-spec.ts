import { useIntegrationsTestApp } from './support/build-integrations-test-app.js';
import {
  CALLBACK,
  CANARY_CODE,
  CANARY_STATE,
  expectNoSecrets,
  MISSING,
  post,
  SELECT,
  START,
  useGithubAppLeakChecks,
} from './support/github-app-e2e.js';
import { expectValidationErrorBody } from '../../auth/tests/support/error-body.js';
import { ErrorCodes } from '../../core/error-codes.js';

describe('GithubAppController (e2e), type enabled, validation', () => {
  const { ctx, spies } = useIntegrationsTestApp({ githubApp: true });
  useGithubAppLeakChecks(ctx, spies);

  it.each([
    ['both of label and integrationId', { label: 'Work', integrationId: MISSING }],
    ['neither of label and integrationId', {}],
    ['an unknown mode', { label: 'Work', mode: 'steal' }],
    ['a non-uuid integrationId', { integrationId: 'nope' }],
    ['a null label', { label: null }],
    ['a null integrationId', { integrationId: null }],
  ])('answers 400 VALIDATION_FAILED on start with %s', async (_label, body) => {
    const response = await post(ctx, START, ctx.owner, body);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe(ErrorCodes.VALIDATION_FAILED);
    expect(ctx.githubAppStates.rows).toHaveLength(0);
  });

  it.each([
    ['a malformed code', { code: 'bad code!', state: CANARY_STATE }],
    ['a malformed state', { code: CANARY_CODE, state: 'CANARYcanary' }],
    ['an installationId without setupAction', { code: CANARY_CODE, state: CANARY_STATE, installationId: 1 }],
    ['a setupAction without installationId', { code: CANARY_CODE, state: CANARY_STATE, setupAction: 'install' }],
    ['a request setupAction', { code: CANARY_CODE, state: CANARY_STATE, installationId: 1, setupAction: 'request' }],
    ['a string installationId', { code: CANARY_CODE, state: CANARY_STATE, installationId: '1', setupAction: 'install' }],
    ['a zero installationId', { code: CANARY_CODE, state: CANARY_STATE, installationId: 0, setupAction: 'install' }],
    ['an unsafe installationId', { code: CANARY_CODE, state: CANARY_STATE, installationId: 2 ** 53, setupAction: 'install' }],
    ['a null installationId', { code: CANARY_CODE, state: CANARY_STATE, installationId: null, setupAction: 'install' }],
  ])('answers 400 VALIDATION_FAILED on callback with %s, never echoing code or state', async (_label, body) => {
    const response = await post(ctx, CALLBACK, ctx.owner, body);

    expectValidationErrorBody(response);
    expectNoSecrets(response);
    expect(ctx.github.totalCallCount).toBe(0);
  });

  it.each([
    ['no installationId', { state: CANARY_STATE }],
    ['a malformed state', { state: 'x', installationId: 1 }],
  ])('answers 400 VALIDATION_FAILED on select with %s', async (_label, body) => {
    expectValidationErrorBody(await post(ctx, SELECT, ctx.owner, body));
  });
});

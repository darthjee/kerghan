import { useIntegrationsTestApp } from './support/build-integrations-test-app.js';
import {
  callback,
  CANARY_CODE,
  CANARY_STATE,
  expectNoCanary,
  startState,
  useOauthAppLeakChecks,
} from './support/oauth-app-e2e.js';
import { expectErrorBody, expectValidationErrorBody } from '../../auth/tests/support/error-body.js';
import { ErrorCodes } from '../../core/error-codes.js';

describe('OauthAppController (e2e), type enabled, state', () => {
  const { ctx } = useIntegrationsTestApp({ oauthApp: true });
  useOauthAppLeakChecks(ctx);

  it('answers the same 400 to a replay, without a GitHub call or a counted failure', async () => {
    const state = await startState(ctx, { label: 'Work' });
    await callback(ctx, ctx.owner, { code: CANARY_CODE, state }).expect(201);
    ctx.github.reset();

    const response = await callback(ctx, ctx.owner, { code: CANARY_CODE, state });

    expectErrorBody(response, { status: 400, code: ErrorCodes.INTEGRATION_REDIRECT_STATE_INVALID });
    expect(ctx.github.totalCallCount).toBe(0);
    expect(ctx.guard.state.get(ctx.userRepo.rows[0].id)?.failedAttempts ?? 0).toBe(0);
  });

  it.each([
    ['expired', async (): Promise<string> => {
      const state = await startState(ctx, { label: 'Work' });
      ctx.oauthStates.rows[0].expiresAt = new Date(Date.now() - 1000);
      return state;
    }],
    ['unknown', async (): Promise<string> => CANARY_STATE],
    ['wrong-secret', async (): Promise<string> => `${(await startState(ctx, { label: 'Work' })).split('.')[0]}.${CANARY_STATE.split('.')[1]}`],
  ])('answers the same 400 to an %s state', async (_label, makeState) => {
    const response = await callback(ctx, ctx.owner, { code: CANARY_CODE, state: await makeState() });

    expectErrorBody(response, { status: 400, code: ErrorCodes.INTEGRATION_REDIRECT_STATE_INVALID });
    expect(ctx.github.totalCallCount).toBe(0);
    expectNoCanary(response);
  });

  it('answers the same 400 to another user\'s state, leaving it usable', async () => {
    const state = await startState(ctx, { label: 'Work' });

    expectErrorBody(await callback(ctx, ctx.intruder, { code: CANARY_CODE, state }), {
      status: 400,
      code: ErrorCodes.INTEGRATION_REDIRECT_STATE_INVALID,
    });
    expect(ctx.github.totalCallCount).toBe(0);
    await callback(ctx, ctx.owner, { code: CANARY_CODE, state }).expect(201);
  });

  it('makes a single code exchange for two parallel callbacks with one state', async () => {
    const state = await startState(ctx, { label: 'Work' });

    const statuses = (await Promise.all([
      callback(ctx, ctx.owner, { code: CANARY_CODE, state }),
      callback(ctx, ctx.owner, { code: CANARY_CODE, state }),
    ])).map((response) => response.status).sort();

    expect(statuses).toEqual([201, 400]);
    expect(ctx.github.exchangeCalls).toHaveLength(1);
  });

  it.each([
    ['a malformed state', { code: CANARY_CODE, state: 'CANARYcanary' }],
    ['a malformed code', { code: 'CANARYcanary code!', state: CANARY_STATE }],
    ['a missing code', { state: CANARY_STATE }],
  ])('answers 400 VALIDATION_FAILED on %s, never echoing the values', async (_label, body) => {
    const response = await callback(ctx, ctx.owner, body);

    expectValidationErrorBody(response);
    expectNoCanary(response);
  });
});

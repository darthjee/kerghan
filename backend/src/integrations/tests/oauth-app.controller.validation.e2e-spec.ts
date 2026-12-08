import { createIntegration, useIntegrationsTestApp } from './support/build-integrations-test-app.js';
import {
  connect,
  MISSING,
  start,
  useOauthAppLeakChecks,
} from './support/oauth-app-e2e.js';
import { expectErrorBody, expectValidationErrorBody } from '../../auth/tests/support/error-body.js';
import { ErrorCodes } from '../../core/error-codes.js';

describe('OauthAppController (e2e), type enabled, start validation and checks', () => {
  const { ctx } = useIntegrationsTestApp({ oauthApp: true });
  useOauthAppLeakChecks(ctx);

  it.each([
    ['both', { label: 'Work', integrationId: MISSING }],
    ['neither', {}],
  ])('answers 400 VALIDATION_FAILED with %s of label and integrationId', async (_label, body) => {
    expectValidationErrorBody(await start(ctx, ctx.owner, body));
    expect(ctx.oauthStates.rows).toHaveLength(0);
  });

  it.each([
    ['a blank label', { label: '   ' }],
    ['a malformed integrationId', { integrationId: 'nope' }],
    ['a null label', { label: null }],
    ['a null integrationId', { integrationId: null }],
  ])('answers 400 on %s', async (_label, body) => {
    expectValidationErrorBody(await start(ctx, ctx.owner, body));
  });

  it('answers 404 for another user\'s integrationId, and for an admin', async () => {
    const id = await connect(ctx);

    expectErrorBody(await start(ctx, ctx.intruder, { integrationId: id }), { status: 404, code: 'NOT_FOUND' });
    expectErrorBody(await start(ctx, ctx.admin, { integrationId: id }), { status: 404, code: 'NOT_FOUND' });
    expect(ctx.oauthStates.rows).toHaveLength(0);
  });

  it('answers 400 INTEGRATION_FLOW_UNSUPPORTED for a pat target', async () => {
    const id = (await createIntegration(ctx, ctx.owner)).body.id;

    expectErrorBody(await start(ctx, ctx.owner, { integrationId: id }), { status: 400, code: ErrorCodes.INTEGRATION_FLOW_UNSUPPORTED });
  });

  it('answers 423 during the cool-off and 409 on a duplicate label', async () => {
    await connect(ctx, 'Work');
    expectErrorBody(await start(ctx, ctx.owner, { label: 'work' }), { status: 409, code: ErrorCodes.INTEGRATION_LABEL_TAKEN });

    ctx.guard.state.set(ctx.userRepo.rows[0].id, { failedAttempts: 3, lockedUntil: new Date(Date.now() + 60000) });
    expectErrorBody(await start(ctx, ctx.owner, { label: 'Other' }), { status: 423, code: ErrorCodes.INTEGRATION_CREDENTIAL_LOCKED });
  });
});

import { call, createIntegration, useIntegrationsTestApp } from './support/build-integrations-test-app.js';
import { CANARY_OAUTH_TOKEN } from './support/fake-github-client.js';
import { CANARY_FINE } from './support/integrations-harness.js';
import { connect, useOauthAppLeakChecks } from './support/oauth-app-e2e.js';
import { expectErrorBody } from '../../auth/tests/support/error-body.js';
import { ErrorCodes } from '../../core/error-codes.js';

describe('OauthAppController (e2e), type enabled, generic routes', () => {
  const { ctx } = useIntegrationsTestApp({ oauthApp: true });
  useOauthAppLeakChecks(ctx);

  it('reject creating an oauth_app integration from a pasted credential', async () => {
    const response = await createIntegration(ctx, ctx.owner, { type: 'oauth_app', credential: { token: CANARY_OAUTH_TOKEN } });

    expectErrorBody(response, { status: 400, code: ErrorCodes.INTEGRATION_FLOW_UNSUPPORTED });
  });

  it('reject replacing an oauth_app credential by paste', async () => {
    const id = await connect(ctx);

    const response = await call(ctx.app, 'post', `/integrations/${id}/credential.json`, ctx.owner)
      .send({ credential: { token: CANARY_FINE } });

    expectErrorBody(response, { status: 400, code: ErrorCodes.INTEGRATION_FLOW_UNSUPPORTED });
  });
});

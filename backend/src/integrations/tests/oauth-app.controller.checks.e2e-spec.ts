import { call, useIntegrationsTestApp } from './support/build-integrations-test-app.js';
import {
  CALLBACK,
  CANARY_CODE,
  CANARY_STATE,
  START,
  useOauthAppLeakChecks,
} from './support/oauth-app-e2e.js';
import { expectErrorBody } from '../../auth/tests/support/error-body.js';
import { ErrorCodes } from '../../core/error-codes.js';

describe('OauthAppController (e2e), type enabled, access, caching and CSRF', () => {
  const { ctx } = useIntegrationsTestApp({ oauthApp: true });
  useOauthAppLeakChecks(ctx);

  it.each([[START], [CALLBACK]])('answers 401 to an unauthenticated POST %s', async (path) => {
    expectErrorBody(await call(ctx.app, 'post', path).send({}), { status: 401, code: 'UNAUTHORIZED' });
  });

  it.each([
    [START, { label: 'Work' }, 200],
    [CALLBACK, { code: CANARY_CODE, state: CANARY_STATE }, 400],
  ])('marks POST %s as never cached', async (path, body, status) => {
    const response = await call(ctx.app, 'post', path, ctx.owner).send(body).expect(status);

    expect(response.headers['x-skip-cache']).toBe('true');
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it.each([
    [START, { label: 'Work' }],
    [CALLBACK, { code: CANARY_CODE, state: CANARY_STATE }],
  ])('rejects a cross-site POST %s with 403', async (path, body) => {
    const response = await call(ctx.app, 'post', path, ctx.owner)
      .set({ 'Sec-Fetch-Site': 'cross-site', Origin: 'https://evil.example' })
      .send(body);

    expectErrorBody(response, { status: 403, code: ErrorCodes.FORBIDDEN });
    expect(ctx.oauthStates.rows).toHaveLength(0);
    expect(ctx.github.totalCallCount).toBe(0);
  });
});

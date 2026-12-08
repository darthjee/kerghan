import { useIntegrationsTestApp } from './support/build-integrations-test-app.js';
import {
  CANARY_OAUTH_TOKEN,
  githubUserResponse,
  oauthExchangeResponse,
} from './support/fake-github-client.js';
import {
  callback,
  CANARY_CODE,
  expectNoCanary,
  startState,
  useOauthAppLeakChecks,
} from './support/oauth-app-e2e.js';
import { expectErrorBody } from '../../auth/tests/support/error-body.js';
import { ErrorCodes } from '../../core/error-codes.js';
import { GithubClientError } from '../github-client.service.js';

describe('OauthAppController (e2e), type enabled, callback error mapping', () => {
  const { ctx } = useIntegrationsTestApp({ oauthApp: true });
  useOauthAppLeakChecks(ctx);

  it.each([
    ['bad_verification_code', (): unknown => ctx.github.exchangeRespondWith(oauthExchangeResponse({ accessToken: null, error: 'bad_verification_code' })), 422, ErrorCodes.INTEGRATION_CREDENTIAL_INVALID, 1, false],
    ['a 401 on GET /user', (): unknown => ctx.github.respondWith(githubUserResponse({ status: 401, login: null })), 422, ErrorCodes.INTEGRATION_CREDENTIAL_INVALID, 1, true],
    ['no repo scope', (): unknown => ctx.github.respondWith(githubUserResponse({ oauthScopes: 'gist' })), 422, ErrorCodes.INTEGRATION_INSUFFICIENT_PERMISSIONS, 1, true],
    ['another exchange error', (): unknown => ctx.github.exchangeRespondWith(oauthExchangeResponse({ accessToken: null, error: 'incorrect_client_credentials' })), 502, ErrorCodes.GITHUB_UNAVAILABLE, 0, false],
    ['a 5xx on GET /user', (): unknown => ctx.github.respondWith(githubUserResponse({ status: 503, login: null })), 502, ErrorCodes.GITHUB_UNAVAILABLE, 0, true],
    ['a network error on the exchange', (): unknown => ctx.github.exchangeRespondWith(new GithubClientError('network_error')), 502, ErrorCodes.GITHUB_UNAVAILABLE, 0, false],
  ])('maps %s', async (_label, script, status, code, counted, revoked) => {
    const state = await startState(ctx, { label: 'Work' });
    script();

    const response = await callback(ctx, ctx.owner, { code: CANARY_CODE, state });

    expectErrorBody(response, { status, code });
    expect(ctx.guard.state.get(ctx.userRepo.rows[0].id)?.failedAttempts ?? 0).toBe(counted);
    expect(ctx.github.revokedTokens).toEqual(revoked ? [CANARY_OAUTH_TOKEN] : []);
    expect(ctx.repo.rows).toHaveLength(0);
    expectNoCanary(response);
  });

  it('answers a rate limit with 503 GITHUB_RATE_LIMITED and Retry-After', async () => {
    const state = await startState(ctx, { label: 'Work' });
    ctx.github.exchangeRespondWith(oauthExchangeResponse({ status: 429, accessToken: null, retryAfter: 61 }));

    const response = await callback(ctx, ctx.owner, { code: CANARY_CODE, state });

    expectErrorBody(response, { status: 503, code: ErrorCodes.GITHUB_RATE_LIMITED });
    expect(response.headers['retry-after']).toBe('61');
  });
});

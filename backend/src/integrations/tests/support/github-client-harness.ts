import { inspect } from 'node:util';
import { GithubClientError, GithubClientService } from '../../github-client.service.js';
import { Secret } from '../../secret.js';

/**
 * The shared support of the `GithubClientService` specs: canary secrets,
 * request builders, the no-canary assertion, raw-text responses and the
 * `fetch` spy setup.
 */

/** A canary personal access token. */
export const CANARY = 'ghp_CANARYcanary0000000000000000000000';
/** A canary OAuth access token. */
export const CANARY_OAUTH = 'gho_CANARYcanaryOAUTH000000000000000000';
/** A canary OAuth authorization code. */
export const CANARY_CODE = 'CANARYcanaryCODE0123';
/** A canary OAuth App client secret. */
export const CANARY_CLIENT_SECRET = 'CANARYcanarySECRET0123456789abcdef012345';
/** A canary PKCE code verifier. */
export const CANARY_VERIFIER = 'CANARYcanaryVERIFIER0123456789abcdefABCDEF';
/** The OAuth App client id. */
export const CLIENT_ID = 'Ov23liAbCdEf01234567';
/** The OAuth App callback URL. */
export const REDIRECT_URI = 'https://kerghan.example.com/integrations/oauth_app/callback';

/** The service under test and the `fetch` spy, rebuilt before each test. */
export interface GithubClientFetch {
  service: GithubClientService;
  fetchMock: jest.SpyInstance;
}

/**
 * Builds a code exchange request with canary secrets.
 * @returns {Parameters<GithubClientService['exchangeOauthCode']>[0]} The request.
 */
export function exchangeRequest(): Parameters<GithubClientService['exchangeOauthCode']>[0] {
  return {
    clientId: CLIENT_ID,
    clientSecret: new Secret(CANARY_CLIENT_SECRET),
    code: new Secret(CANARY_CODE),
    codeVerifier: new Secret(CANARY_VERIFIER),
    redirectUri: REDIRECT_URI,
  };
}

/**
 * Builds a revocation request with canary secrets.
 * @returns {Parameters<GithubClientService['revokeOauthToken']>[0]} The request.
 */
export function revokeRequest(): Parameters<GithubClientService['revokeOauthToken']>[0] {
  return { clientId: CLIENT_ID, clientSecret: new Secret(CANARY_CLIENT_SECRET), token: new Secret(CANARY_OAUTH) };
}

/**
 * Asserts an error holds none of the canaries.
 * @param {Error} error - The error.
 * @returns {void}
 */
export function expectNoCanary(error: Error): void {
  const text = `${error.message} ${error.stack ?? ''} ${JSON.stringify(error)} ${inspect(error, { depth: 10 })}`;

  expect(text).not.toContain('CANARYcanary');
}

/**
 * Builds a fetch `Response` with a raw text body (not JSON-encoded, unlike
 * `github-raw.ts`' `jsonResponse()`).
 * @param {number} status - The HTTP status.
 * @param {string} body - The body text.
 * @param {Record<string, string>} headers - The response headers.
 * @returns {Response} The response.
 */
export function reply(status: number, body: string, headers: Record<string, string> = {}): Response {
  return new Response(body, { status, headers });
}

/**
 * Captures what a GitHub client call throws.
 * @param {Promise<unknown>} promise - The call.
 * @returns {Promise<GithubClientError>} The thrown error.
 */
export async function thrown(promise: Promise<unknown>): Promise<GithubClientError> {
  try {
    await promise;
  } catch (error) {
    return error as GithubClientError;
  }

  throw new Error('expected the GitHub client call to throw');
}

/**
 * Registers, for the calling `describe` block, a `beforeEach` that builds a
 * fresh `GithubClientService` and spies on `globalThis.fetch`, and an
 * `afterEach` that restores every mock.
 * @returns {GithubClientFetch} The holder of the current service and spy.
 */
export function useGithubClientFetch(): GithubClientFetch {
  const setup = {} as GithubClientFetch;

  beforeEach(() => {
    setup.service = new GithubClientService();
    setup.fetchMock = jest.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  return setup;
}

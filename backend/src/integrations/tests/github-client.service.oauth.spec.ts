import { inspect } from 'node:util';
import {
  CANARY_CLIENT_SECRET,
  CANARY_CODE,
  CANARY_OAUTH,
  CANARY_VERIFIER,
  CLIENT_ID,
  exchangeRequest,
  expectNoCanary,
  REDIRECT_URI,
  reply,
  revokeRequest,
  thrown,
  useGithubClientFetch,
} from './support/github-client-harness.js';
import {
  UNRECOGNIZED_OAUTH_ERROR,
  GITHUB_API_VERSION,
  GITHUB_MAX_BODY_BYTES,
  GithubClientError,
  GithubClientService,
  GITHUB_USER_AGENT,
} from '../github-client.service.js';
import { Secret } from '../secret.js';

describe('GithubClientService', () => {
  const github = useGithubClientFetch();
  let service: GithubClientService;
  let fetchMock: jest.SpyInstance;

  beforeEach(() => {
    ({ service, fetchMock } = github);
  });

  describe('exchangeOauthCode', () => {
    it('POSTs the form-encoded exchange to github.com with Accept JSON and the User-Agent', async () => {
      fetchMock.mockResolvedValue(reply(200, '{"access_token":"x","token_type":"bearer","scope":"repo"}'));

      await service.exchangeOauthCode(exchangeRequest());

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('https://github.com/login/oauth/access_token');
      expect(init.method).toBe('POST');
      expect(init.headers).toEqual({
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': GITHUB_USER_AGENT,
      });
      expect(Object.fromEntries(new URLSearchParams(init.body as string))).toEqual({
        client_id: CLIENT_ID,
        client_secret: CANARY_CLIENT_SECRET,
        code: CANARY_CODE,
        redirect_uri: REDIRECT_URI,
        code_verifier: CANARY_VERIFIER,
      });
      expect(init.redirect).toBe('error');
      expect(init.signal).toBeInstanceOf(AbortSignal);
    });

    it('wraps the access token in a Secret', async () => {
      fetchMock.mockResolvedValue(reply(200, `{"access_token":"${CANARY_OAUTH}","token_type":"bearer","scope":"repo"}`));

      const answer = await service.exchangeOauthCode(exchangeRequest());

      expect(answer.accessToken).toBeInstanceOf(Secret);
      expect(answer.accessToken?.reveal()).toBe(CANARY_OAUTH);
      expect(answer.error).toBeNull();
      expect(answer.status).toBe(200);
      expect(JSON.stringify(answer)).not.toContain(CANARY_OAUTH);
    });

    it('parses the error code and never keeps the description', async () => {
      fetchMock.mockResolvedValue(reply(200, JSON.stringify({
        error: 'bad_verification_code',
        error_description: `The code ${CANARY_CODE} is incorrect or expired.`,
        error_uri: 'https://docs.github.com',
      })));

      const answer = await service.exchangeOauthCode(exchangeRequest());

      expect(answer).toEqual({
        status: 200,
        accessToken: null,
        error: 'bad_verification_code',
        rateLimitRemaining: null,
        rateLimitReset: null,
        retryAfter: null,
      });
      expect(inspect(answer)).not.toContain('CANARYcanary');
    });

    it('replaces a free-form error value', async () => {
      fetchMock.mockResolvedValue(reply(200, JSON.stringify({ error: `Bad ${CANARY_CODE}` })));

      expect((await service.exchangeOauthCode(exchangeRequest())).error).toBe(UNRECOGNIZED_OAUTH_ERROR);
    });

    it.each([
      ['an unparseable body', 'not json'],
      ['a JSON array', '["x"]'],
      ['an empty access token', '{"access_token":""}'],
      ['a non-string access token', '{"access_token":42}'],
    ])('answers no token and no error for %s', async (_label, body) => {
      fetchMock.mockResolvedValue(reply(200, body));

      expect(await service.exchangeOauthCode(exchangeRequest())).toMatchObject({ accessToken: null, error: null });
    });

    it('answers no token for a body over the size cap', async () => {
      fetchMock.mockResolvedValue(reply(200, `{"access_token":"${'x'.repeat(GITHUB_MAX_BODY_BYTES)}"}`));

      expect((await service.exchangeOauthCode(exchangeRequest())).accessToken).toBeNull();
    });

    it('normalises the status and rate-limit headers', async () => {
      fetchMock.mockResolvedValue(reply(429, '{}', { 'Retry-After': '30', 'X-RateLimit-Remaining': '0' }));

      expect(await service.exchangeOauthCode(exchangeRequest())).toMatchObject({
        status: 429,
        retryAfter: 30,
        rateLimitRemaining: 0,
      });
    });

    it.each([
      ['timeout', new DOMException('aborted due to timeout', 'TimeoutError')],
      ['network_error', new TypeError(`fetch failed ${CANARY_CLIENT_SECRET} ${CANARY_CODE}`)],
    ])('rethrows a %s as a sanitized error without the canaries', async (reason, failure) => {
      fetchMock.mockRejectedValue(failure);

      const error = await thrown(service.exchangeOauthCode(exchangeRequest()));

      expect(error).toBeInstanceOf(GithubClientError);
      expect(error.reason).toBe(reason);
      expectNoCanary(error);
    });
  });

  describe('revokeOauthToken', () => {
    it('DELETEs the single token with HTTP Basic app credentials, never the grant', async () => {
      fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

      expect(await service.revokeOauthToken(revokeRequest())).toEqual({ status: 204 });

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(`https://api.github.com/applications/${CLIENT_ID}/token`);
      expect(url).not.toContain('grant');
      expect(init.method).toBe('DELETE');
      expect(init.headers).toEqual({
        Authorization: `Basic ${Buffer.from(`${CLIENT_ID}:${CANARY_CLIENT_SECRET}`).toString('base64')}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': GITHUB_API_VERSION,
        'User-Agent': GITHUB_USER_AGENT,
        'Content-Type': 'application/json',
      });
      expect(JSON.parse(init.body as string)).toEqual({ access_token: CANARY_OAUTH });
      expect(init.redirect).toBe('error');
      expect(init.signal).toBeInstanceOf(AbortSignal);
    });

    it('answers GitHub\'s status on failures', async () => {
      fetchMock.mockResolvedValue(reply(422, '{"message":"Validation Failed"}'));

      expect(await service.revokeOauthToken(revokeRequest())).toEqual({ status: 422 });
    });

    it.each([
      ['timeout', new DOMException('aborted due to timeout', 'TimeoutError')],
      ['network_error', new TypeError(`fetch failed ${CANARY_CLIENT_SECRET} ${CANARY_OAUTH}`)],
    ])('rethrows a %s as a sanitized error without the canaries', async (reason, failure) => {
      fetchMock.mockRejectedValue(failure);

      const error = await thrown(service.revokeOauthToken(revokeRequest()));

      expect(error.reason).toBe(reason);
      expectNoCanary(error);
    });
  });
});

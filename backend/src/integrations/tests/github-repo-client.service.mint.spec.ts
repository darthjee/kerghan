import { ISSUE_READ_PERMISSIONS, ISSUE_WRITE_PERMISSIONS, REPO_LISTING_PERMISSIONS } from '../github-installation-permissions.js';
import { parseMintedToken } from '../github-repo-response.js';
import { Secret } from '../secret.js';
import { jsonResponse } from './support/github-builders.js';
import { useGithubRepoClient } from './support/github-repo-client-harness.js';
import { fetchCalls, fetchMock } from './support/no-network-guard.js';

describe('GithubRepoClientService', () => {
  const repo = useGithubRepoClient();

  describe('mintInstallationToken', () => {
    const JWT = new Secret('CANARYcanaryJWT');

    it('POSTs with exactly {"permissions":{"metadata":"read"}} and parses the token into a Secret', async () => {
      fetchMock().mockResolvedValueOnce(jsonResponse(201, { token: 'ghs_CANARYcanaryMINT', expires_at: '2026-01-01T01:00:00Z' }));

      const minted = await repo.client.mintInstallationToken(JWT, 77, REPO_LISTING_PERMISSIONS);
      const [call] = fetchCalls();

      expect(call.url).toBe('https://api.github.com/app/installations/77/access_tokens');
      expect(call.init.method).toBe('POST');
      expect(call.init.body).toBe('{"permissions":{"metadata":"read"}}');
      expect(call.init.redirect).toBe('manual');
      expect(call.headers.Authorization).toBe('Bearer CANARYcanaryJWT');
      expect(minted).toEqual({ kind: 'ok', token: expect.any(Secret), expiresAt: new Date('2026-01-01T01:00:00Z') });
      expect(JSON.stringify(minted)).not.toContain('CANARYcanary');
    });

    it.each([
      ['the listing set', REPO_LISTING_PERMISSIONS, '{"permissions":{"metadata":"read"}}'],
      ['the issue read set', ISSUE_READ_PERMISSIONS, '{"permissions":{"issues":"read","metadata":"read"}}'],
      ['the issue write set', ISSUE_WRITE_PERMISSIONS, '{"permissions":{"issues":"write"}}'],
    ])('POSTs %s as the whole permissions body', async (_name, permissions, body) => {
      fetchMock().mockResolvedValueOnce(jsonResponse(201, { token: 'ghs_x', expires_at: '2026-01-01T01:00:00Z' }));

      await repo.client.mintInstallationToken(JWT, 77, permissions);

      expect(fetchCalls()[0].init.body).toBe(body);
    });

    it.each([
      [404, {}, { kind: 'uninstalled' }],
      [403, {}, { kind: 'suspended' }],
      [401, {}, { kind: 'jwt_rejected' }],
      [403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1767229800' },
        { kind: 'rate_limited', resetAt: new Date(1_767_229_800_000) }],
      [500, {}, { kind: 'unavailable', reason: 'server_error' }],
      [302, {}, { kind: 'unavailable', reason: 'redirect' }],
      [422, {}, { kind: 'unavailable', reason: 'unexpected' }],
    ])('maps a mint %i', async (status, headers, expected) => {
      fetchMock().mockResolvedValueOnce(jsonResponse(status, {}, headers as Record<string, string>));

      expect(await repo.client.mintInstallationToken(JWT, 77, REPO_LISTING_PERMISSIONS)).toEqual(expected);
    });

    it('maps a mint timeout', async () => {
      fetchMock().mockRejectedValueOnce(new DOMException('timed out', 'TimeoutError'));

      expect(await repo.client.mintInstallationToken(JWT, 77, REPO_LISTING_PERMISSIONS)).toEqual({ kind: 'unavailable', reason: 'timeout' });
    });

    it.each([
      ['no token', { expires_at: '2026-01-01T01:00:00Z' }],
      ['an empty token', { token: '', expires_at: '2026-01-01T01:00:00Z' }],
      ['no expiry', { token: 'ghs_x' }],
      ['a bad expiry', { token: 'ghs_x', expires_at: 'soon' }],
    ])('answers unavailable (unexpected) for a 201 with %s', async (_name, body) => {
      fetchMock().mockResolvedValueOnce(jsonResponse(201, body));

      expect(await repo.client.mintInstallationToken(JWT, 77, REPO_LISTING_PERMISSIONS)).toEqual({ kind: 'unavailable', reason: 'unexpected' });
    });

    it('parses an over-cap mint body as unexpected', () => {
      expect(parseMintedToken(null)).toEqual({ kind: 'unavailable', reason: 'unexpected' });
    });
  });
});

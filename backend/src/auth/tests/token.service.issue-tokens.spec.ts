import { LessThan } from 'typeorm';
import { User } from '../entities/user.entity.js';
import { TokenService } from '../token.service.js';
import { buildTokenServiceHarness, TokenServiceHarness, tokenUser } from './support/token-service-harness.js';

describe('TokenService', () => {
  let harness: TokenServiceHarness;
  let service: TokenService;

  beforeEach(() => {
    harness = buildTokenServiceHarness();
    service = harness.buildService();
  });

  describe('issueTokens', () => {
    const user = tokenUser;

    it('prunes the user\'s expired refresh-token rows', async () => {
      await service.issueTokens(user);

      expect(harness.refreshTokenRepository.delete).toHaveBeenCalledWith({
        userId: 7,
        expiresAt: LessThan(expect.any(Date)),
      });
    });

    it('prunes before saving the new row', async () => {
      await service.issueTokens(user);

      expect(harness.refreshTokenRepository.delete.mock.invocationCallOrder[0])
        .toBeLessThan(harness.refreshTokenRepository.save.mock.invocationCallOrder[0]);
    });

    it('resolves with the user and the freshly issued token pair', async () => {
      const result = await service.issueTokens(user);

      expect(result.user).toBe(user);
      expect(result.accessToken).toBe('signed-access-token');
      expect(result.refreshToken).toEqual(expect.any(String));
    });

    it('exposes the persisted row\'s expiresAt as refreshTokenExpiresAt', async () => {
      const result = await service.issueTokens(user);
      const saved = harness.refreshTokenRepository.save.mock.calls[0][0];

      expect(result.refreshTokenExpiresAt).toBeInstanceOf(Date);
      expect(result.refreshTokenExpiresAt).toBe(saved.expiresAt);
    });

    it('signs the access token with the user sub, sid, username and isAdmin claims', async () => {
      await service.issueTokens(user);

      expect(harness.jwtService.sign).toHaveBeenCalledWith({
        sub: 7,
        sid: expect.any(String),
        username: 'darthjee',
        isAdmin: false,
      });
    });

    it('signs the access token with isAdmin: true for an admin user', async () => {
      await service.issueTokens({ ...user, isAdmin: true } as User);

      expect(harness.jwtService.sign).toHaveBeenCalledWith(expect.objectContaining({ isAdmin: true }));
    });

    it('persists the refresh token as its SHA-256 hash, never in plaintext', async () => {
      const result = await service.issueTokens(user);
      const saved = harness.refreshTokenRepository.save.mock.calls[0][0];

      expect(saved).toEqual(
        expect.objectContaining({ userId: 7, revokedAt: null, tokenHash: expect.any(String) }),
      );
      expect(saved.tokenHash).not.toBe(result.refreshToken);
      expect(saved.tokenHash).toBe(service.hashToken(result.refreshToken));
    });

    it('stores keepSignedIn: false on the row when omitted', async () => {
      await service.issueTokens(user);

      expect(harness.refreshTokenRepository.save.mock.calls[0][0].keepSignedIn).toBe(false);
    });

    it('stores keepSignedIn: true on the row for a persistent session', async () => {
      await service.issueTokens(user, true);

      expect(harness.refreshTokenRepository.save.mock.calls[0][0].keepSignedIn).toBe(true);
    });

    it('mints a fresh session UUID and startedAt when no session is given', async () => {
      const before = Date.now();

      await service.issueTokens(user);

      const row = harness.refreshTokenRepository.save.mock.calls[0][0];

      expect(row.sessionUuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      expect(row.startedAt).toBeInstanceOf(Date);
      expect(row.startedAt.getTime()).toBeGreaterThanOrEqual(before);
    });

    it('mints a distinct session UUID for every new login', async () => {
      await service.issueTokens(user);
      await service.issueTokens(user);

      const [first, second] = harness.refreshTokenRepository.save.mock.calls.map(([row]) => row.sessionUuid);

      expect(first).not.toBe(second);
    });

    it('signs a sid equal to the saved row\'s sessionUuid for a new session', async () => {
      await service.issueTokens(user);

      const row = harness.refreshTokenRepository.save.mock.calls[0][0];

      expect(harness.jwtService.sign.mock.calls[0][0].sid).toBe(row.sessionUuid);
    });

    it('signs the carried session\'s sessionUuid as sid on rotation', async () => {
      await service.issueTokens(user, false, { sessionUuid: 'existing-session', startedAt: new Date() });

      const row = harness.refreshTokenRepository.save.mock.calls[0][0];

      expect(harness.jwtService.sign.mock.calls[0][0].sid).toBe('existing-session');
      expect(row.sessionUuid).toBe('existing-session');
    });

    it('copies the given session identity onto the new row', async () => {
      const startedAt = new Date('2026-10-01T00:00:00Z');

      await service.issueTokens(user, true, { sessionUuid: 'existing-session', startedAt });

      const row = harness.refreshTokenRepository.save.mock.calls[0][0];

      expect(row.sessionUuid).toBe('existing-session');
      expect(row.startedAt).toBe(startedAt);
    });
  });
});

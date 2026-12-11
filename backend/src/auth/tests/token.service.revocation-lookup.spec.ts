import { createHash } from 'node:crypto';
import { IsNull, Not } from 'typeorm';
import { RefreshToken } from '../entities/refresh-token.entity.js';
import { TokenService } from '../token.service.js';
import { buildTokenServiceHarness, TokenServiceHarness } from './support/token-service-harness.js';

describe('TokenService', () => {
  let harness: TokenServiceHarness;
  let service: TokenService;

  beforeEach(() => {
    harness = buildTokenServiceHarness();
    service = harness.buildService();
  });

  describe('hashToken', () => {
    it('returns the SHA-256 hex digest of the value', () => {
      expect(service.hashToken('abc')).toBe(
        'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
      );
    });

    it('is stable and matches a freshly computed digest', () => {
      const value = 'a-refresh-token';

      expect(service.hashToken(value)).toBe(
        createHash('sha256').update(value).digest('hex'),
      );
    });
  });

  describe('revokeToken', () => {
    it('revokes the row by id, only while it is still unrevoked', async () => {
      await service.revokeToken(10, 'admin_denied');

      expect(harness.refreshTokenRepository.update).toHaveBeenCalledWith(
        { id: 10, revokedAt: IsNull() },
        { revokedAt: expect.any(Date), revokedReason: 'admin_denied' },
      );
    });
  });

  describe('revokeUserTokens', () => {
    it('revokes every unrevoked token of the user when no keep token is given', async () => {
      await service.revokeUserTokens(7, 'logout');

      expect(harness.refreshTokenRepository.update).toHaveBeenCalledWith(
        { userId: 7, revokedAt: IsNull() },
        { revokedAt: expect.any(Date), revokedReason: 'logout' },
      );
    });

    it('excludes the kept token by its hash when a keep token is given', async () => {
      await service.revokeUserTokens(7, 'password_change', 'current-token');

      expect(harness.refreshTokenRepository.update).toHaveBeenCalledWith(
        {
          userId: 7,
          revokedAt: IsNull(),
          tokenHash: Not(createHash('sha256').update('current-token').digest('hex')),
        },
        { revokedAt: expect.any(Date), revokedReason: expect.any(String) },
      );
    });

    it('treats an empty keep token as no keep token', async () => {
      await service.revokeUserTokens(7, 'password_change', '');

      expect(harness.refreshTokenRepository.update).toHaveBeenCalledWith(
        { userId: 7, revokedAt: IsNull() },
        { revokedAt: expect.any(Date), revokedReason: expect.any(String) },
      );
    });
  });

  describe('findActiveToken', () => {
    const activeRow = {
      id: 10,
      userId: 1,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    } as RefreshToken;
    const sha256 = (token: string): string => createHash('sha256').update(token).digest('hex');

    it('resolves with the active row, looked up by the token hash', async () => {
      harness.refreshTokenRepository.findOneBy.mockResolvedValue(activeRow);

      await expect(service.findActiveToken('a-refresh-token')).resolves.toBe(activeRow);
      expect(harness.refreshTokenRepository.findOneBy).toHaveBeenCalledWith({ tokenHash: sha256('a-refresh-token') });
    });

    it('resolves with null without any lookup when no token is presented', async () => {
      await expect(service.findActiveToken(undefined)).resolves.toBeNull();
      await expect(service.findActiveToken('')).resolves.toBeNull();
      expect(harness.refreshTokenRepository.findOneBy).not.toHaveBeenCalled();
    });

    it('resolves with null for an unknown token', async () => {
      harness.refreshTokenRepository.findOneBy.mockResolvedValue(null);

      await expect(service.findActiveToken('unknown')).resolves.toBeNull();
    });

    it('resolves with null for an expired token', async () => {
      harness.refreshTokenRepository.findOneBy.mockResolvedValue({
        ...activeRow,
        expiresAt: new Date(Date.now() - 1000),
      });

      await expect(service.findActiveToken('expired')).resolves.toBeNull();
    });

    it('resolves with null for a revoked token, without revoking anything', async () => {
      harness.refreshTokenRepository.findOneBy.mockResolvedValue({
        ...activeRow,
        revokedAt: new Date(),
        revokedReason: 'rotated',
      });

      await expect(service.findActiveToken('revoked')).resolves.toBeNull();
      expect(harness.refreshTokenRepository.update).not.toHaveBeenCalled();
    });
  });
});

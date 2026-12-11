import { TokenService } from '../token.service.js';
import { buildTokenServiceHarness, TokenServiceHarness, tokenUser } from './support/token-service-harness.js';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

describe('TokenService', () => {
  let harness: TokenServiceHarness;
  let service: TokenService;

  beforeEach(() => {
    harness = buildTokenServiceHarness();
    service = harness.buildService();
  });

  describe('issueTokens TTLs', () => {
    const user = tokenUser;

    const expectTtl = async (
      subject: TokenService,
      keepSignedIn: boolean | undefined,
      ttlMs: number,
    ): Promise<void> => {
      const before = Date.now();

      await (keepSignedIn === undefined
        ? subject.issueTokens(user)
        : subject.issueTokens(user, keepSignedIn));

      const calls = harness.refreshTokenRepository.save.mock.calls;
      const { expiresAt } = calls[calls.length - 1][0];
      const after = Date.now();

      expect(expiresAt.getTime()).toBeGreaterThanOrEqual(before + ttlMs);
      expect(expiresAt.getTime()).toBeLessThanOrEqual(after + ttlMs);
    };

    it('gives the refresh token a 7-day TTL by default', async () => {
      await expectTtl(service, undefined, SEVEN_DAYS_MS);
    });

    it('gives a regular (keepSignedIn: false) refresh token a 7-day TTL', async () => {
      await expectTtl(service, false, SEVEN_DAYS_MS);
    });

    it('gives a persistent (keepSignedIn: true) refresh token a 30-day TTL', async () => {
      await expectTtl(service, true, THIRTY_DAYS_MS);
    });

    describe('with configured TTLs', () => {
      const configured = {
        KERGHAN_REFRESH_TOKEN_TTL_MS: '60000',
        KERGHAN_PERSISTENT_REFRESH_TOKEN_TTL_MS: '120000',
      };

      it('honors KERGHAN_REFRESH_TOKEN_TTL_MS for a regular session', async () => {
        await expectTtl(harness.buildService(configured), false, 60000);
      });

      it('honors KERGHAN_PERSISTENT_REFRESH_TOKEN_TTL_MS for a persistent session', async () => {
        await expectTtl(harness.buildService(configured), true, 120000);
      });
    });

    describe('with non-numeric TTLs', () => {
      const configured = {
        KERGHAN_REFRESH_TOKEN_TTL_MS: 'abc',
        KERGHAN_PERSISTENT_REFRESH_TOKEN_TTL_MS: 'xyz',
      };

      it('falls back to the defaults without warning', async () => {
        const subject = harness.buildService(configured);

        await expectTtl(subject, false, SEVEN_DAYS_MS);
        await expectTtl(subject, true, THIRTY_DAYS_MS);

        expect(harness.logger.warn).not.toHaveBeenCalled();
      });
    });

    describe('with a zero regular TTL', () => {
      it('falls back to the default and warns exactly once across repeated mints', async () => {
        const subject = harness.buildService({ KERGHAN_REFRESH_TOKEN_TTL_MS: '0' });

        await expectTtl(subject, false, SEVEN_DAYS_MS);
        await expectTtl(subject, false, SEVEN_DAYS_MS);
        await expectTtl(subject, false, SEVEN_DAYS_MS);

        expect(harness.logger.warn).toHaveBeenCalledTimes(1);
        expect(harness.logger.warn).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
          key: 'KERGHAN_REFRESH_TOKEN_TTL_MS',
          fallback: SEVEN_DAYS_MS,
        }));
      });
    });

    describe('with a negative persistent TTL', () => {
      it('falls back to the default and warns exactly once across repeated mints', async () => {
        const subject = harness.buildService({ KERGHAN_PERSISTENT_REFRESH_TOKEN_TTL_MS: '-5' });

        await expectTtl(subject, true, THIRTY_DAYS_MS);
        await expectTtl(subject, true, THIRTY_DAYS_MS);

        expect(harness.logger.warn).toHaveBeenCalledTimes(1);
        expect(harness.logger.warn).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
          key: 'KERGHAN_PERSISTENT_REFRESH_TOKEN_TTL_MS',
          fallback: THIRTY_DAYS_MS,
        }));
      });

      it('never logs token material in the warning', async () => {
        const subject = harness.buildService({ KERGHAN_PERSISTENT_REFRESH_TOKEN_TTL_MS: '-5' });
        const result = await subject.issueTokens(user, true);
        const logged = JSON.stringify(harness.logger.warn.mock.calls);

        expect(logged).not.toContain(result.refreshToken);
        expect(logged).not.toContain(result.accessToken);
      });
    });

    describe('with both TTLs non-positive', () => {
      it('warns once per key', async () => {
        const subject = harness.buildService({
          KERGHAN_REFRESH_TOKEN_TTL_MS: '0',
          KERGHAN_PERSISTENT_REFRESH_TOKEN_TTL_MS: '0',
        });

        await subject.issueTokens(user, false);
        await subject.issueTokens(user, true);
        await subject.issueTokens(user, false);
        await subject.issueTokens(user, true);

        expect(harness.logger.warn).toHaveBeenCalledTimes(2);
      });
    });
  });
});

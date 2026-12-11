import { JwtService } from '@nestjs/jwt';
import { RefreshToken } from '../../entities/refresh-token.entity.js';
import { User } from '../../entities/user.entity.js';
import { TokenService } from '../../token.service.js';
import { repoMock, RepoMock } from '../repo-mock.test-support.js';

/**
 * The logger stand-in used by the `TokenService` unit specs.
 */
export type TokenServiceLoggerDouble = {
  debug: jest.Mock;
  info: jest.Mock;
  warn: jest.Mock;
  error: jest.Mock;
};

/**
 * The collaborators shared by the `TokenService` unit specs, plus a factory
 * for new service instances built over them.
 */
export type TokenServiceHarness = {
  refreshTokenRepository: RepoMock<RefreshToken>;
  jwtService: { sign: jest.Mock };
  logger: TokenServiceLoggerDouble;
  /**
   * Builds a new `TokenService` over the harness collaborators. Every call
   * returns a new instance, so the once-per-instance TTL fallback warning
   * starts fresh each time.
   *
   * @param configValues the values the config double returns, keyed by name.
   * @returns a new `TokenService`.
   */
  buildService(configValues?: Record<string, unknown>): TokenService;
};

/**
 * The account the `TokenService` specs mint tokens for. It is never mutated;
 * specs spread it when they need a variation.
 */
export const tokenUser = {
  id: 7,
  username: 'darthjee',
  email: 'darthjee@example.com',
  isAdmin: false,
} as User;

/**
 * Builds fresh `TokenService` collaborators (a refresh-token repository mock,
 * a JWT service double signing `'signed-access-token'` and a logger double).
 * Specs call it in `beforeEach` so nothing leaks between tests.
 *
 * @returns a fresh harness.
 */
export function buildTokenServiceHarness(): TokenServiceHarness {
  const harness: TokenServiceHarness = {
    refreshTokenRepository: repoMock<RefreshToken>(),
    jwtService: { sign: jest.fn().mockReturnValue('signed-access-token') },
    logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
    buildService(configValues: Record<string, unknown> = {}): TokenService {
      const configService = { get: jest.fn((key: string) => configValues[key]) };

      return new TokenService(
        harness.refreshTokenRepository as never,
        harness.jwtService as unknown as JwtService,
        configService as never,
        harness.logger as never,
      );
    },
  };

  return harness;
}

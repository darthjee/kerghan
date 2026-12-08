import { QueryFailedError } from 'typeorm';
import { DefaultUserConfig, DefaultUserSettings } from '../../default-user.config.js';
import { DefaultUserService } from '../../default-user.service.js';
import { User } from '../../entities/user.entity.js';
import { TokenService } from '../../token.service.js';
import { createInMemoryRepo } from './in-memory-repo.js';

/**
 * The plain-text password the default user is configured with in the
 * `DefaultUserService` unit specs.
 */
export const DEFAULT_USER_PASSWORD = 'Sup3r-Secret-Pa$$';

/**
 * Default-user settings with the feature enabled (outside production, no
 * always-authenticated mode, no configured allowlist). Specs override single
 * fields through `buildService(overrides)`.
 */
export const ENABLED_DEFAULT_USER_SETTINGS: DefaultUserSettings = {
  enabled: true,
  alwaysAuthenticated: false,
  username: 'admin',
  email: 'admin@kerghan.local',
  password: DEFAULT_USER_PASSWORD,
  admin: true,
  allowedIps: [],
  allowInProduction: false,
  stage: 'development',
};

/**
 * Builds the error TypeORM raises when an insert hits a MySQL unique
 * constraint (`ER_DUP_ENTRY`).
 *
 * @returns a fresh duplicate-entry query error.
 */
export function duplicateEntryError(): QueryFailedError {
  return new QueryFailedError('INSERT', [], Object.assign(new Error('dup'), { code: 'ER_DUP_ENTRY' }));
}

/**
 * The in-memory user repository backing the `DefaultUserService` unit specs.
 */
export type DefaultUserRepo = ReturnType<typeof createInMemoryRepo<User>>;

/**
 * The `TokenService` stand-in used by the `DefaultUserService` unit specs.
 */
export type DefaultUserTokenServiceDouble = { revokeUserTokens: jest.Mock; issueTokens: jest.Mock };

/**
 * The logger stand-in used by the `DefaultUserService` unit specs.
 */
export type DefaultUserLoggerDouble = { info: jest.Mock; warn: jest.Mock };

/**
 * The collaborators shared by every `DefaultUserService` unit spec, plus
 * builders for the service and for seeded user rows.
 */
export interface DefaultUserServiceHarness {
  userRepo: DefaultUserRepo;
  tokenService: DefaultUserTokenServiceDouble;
  logger: DefaultUserLoggerDouble;
  buildService(overrides?: Partial<DefaultUserSettings>): DefaultUserService;
  seedUser(attrs: Partial<User>): Promise<User>;
}

/**
 * Builds a `TokenService` double: `revokeUserTokens` resolves to `undefined`
 * and `issueTokens` resolves to a session for the given user with the
 * `access`/`refresh` tokens.
 *
 * @returns a fresh token service double.
 */
function tokenServiceDouble(): DefaultUserTokenServiceDouble {
  return {
    revokeUserTokens: jest.fn().mockResolvedValue(undefined),
    issueTokens: jest.fn(async (user: User) => ({
      user,
      accessToken: 'access',
      refreshToken: 'refresh',
      refreshTokenExpiresAt: new Date(),
    })),
  };
}

/**
 * Builds fresh `DefaultUserService` collaborators (an in-memory user
 * repository, a `TokenService` double and a logger double). Call it in each
 * spec's `beforeEach` so every test starts from empty doubles.
 *
 * `buildService(overrides)` builds a new service over the current
 * collaborators, with `ENABLED_DEFAULT_USER_SETTINGS` merged with the given
 * overrides. `seedUser(attrs)` saves an approved, non-admin user row merged
 * with the given attributes through the harness repository.
 *
 * @returns a fresh harness.
 */
export function createDefaultUserServiceHarness(): DefaultUserServiceHarness {
  const harness: DefaultUserServiceHarness = {
    userRepo: createInMemoryRepo<User>(),
    tokenService: tokenServiceDouble(),
    logger: { info: jest.fn(), warn: jest.fn() },
    buildService(overrides: Partial<DefaultUserSettings> = {}): DefaultUserService {
      return new DefaultUserService(
        harness.userRepo as never,
        new DefaultUserConfig({ ...ENABLED_DEFAULT_USER_SETTINGS, ...overrides }),
        harness.tokenService as unknown as TokenService,
        harness.logger as never,
      );
    },
    seedUser(attrs: Partial<User>): Promise<User> {
      return harness.userRepo.save(harness.userRepo.create({ isAdmin: false, status: 'approved', ...attrs }));
    },
  };

  return harness;
}

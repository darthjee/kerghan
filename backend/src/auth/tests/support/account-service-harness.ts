import bcrypt from 'bcryptjs';
import {
  asDefaultUserService,
  defaultUserServiceDouble,
  DefaultUserServiceDouble,
} from './default-user-service-double.js';
import { AccountEditAbuseGuardService } from '../../account-edit-abuse-guard.service.js';
import { AccountService } from '../../account.service.js';
import { AuthService } from '../../auth.service.js';
import { User } from '../../entities/user.entity.js';
import { TokenService } from '../../token.service.js';
import { UserUpdateService } from '../../user-update.service.js';

/**
 * The plain-text password the `AccountService` fixture user's digest is
 * built from.
 */
export const ACCOUNT_CURRENT_PASSWORD = 'current-password';

/**
 * The user-repository stand-in used by the `AccountService` unit specs:
 * `findOneBy` resolves the fixture user and `save` echoes the entity.
 */
export type AccountUserRepoMock = { findOneBy: jest.Mock; save: jest.Mock };

/**
 * The `AuthService` stand-in used by the `AccountService` unit specs.
 */
export type AccountAuthServiceDouble = { assertAvailableForUpdate: jest.Mock };

/**
 * The `AccountEditAbuseGuardService` stand-in used by the `AccountService`
 * unit specs.
 */
export type AccountAbuseGuardDouble = { isLockedOut: jest.Mock; registerFailure: jest.Mock; reset: jest.Mock };

/**
 * The `TokenService` stand-in used by the `AccountService` unit specs.
 */
export type AccountTokenServiceDouble = { revokeUserTokens: jest.Mock };

/**
 * The fixture user, the collaborators and the service instance shared by
 * every `AccountService` unit spec.
 */
export interface AccountServiceHarness {
  user: User;
  userRepository: AccountUserRepoMock;
  authService: AccountAuthServiceDouble;
  abuseGuard: AccountAbuseGuardDouble;
  tokenService: AccountTokenServiceDouble;
  service: AccountService;
  rebuildService(defaultUserService: DefaultUserServiceDouble): AccountService;
}

/**
 * Builds the account the `AccountService` specs edit: id `1`, `darthjee`,
 * an approved non-admin with no GitHub handle, whose password digest
 * (bcrypt, cost 4) matches `ACCOUNT_CURRENT_PASSWORD`.
 *
 * @param overrides attributes replacing the fixture defaults.
 * @returns a fresh user fixture.
 */
export async function accountUser(overrides: Partial<User> = {}): Promise<User> {
  return {
    id: 1,
    username: 'darthjee',
    email: 'darthjee@example.com',
    passwordDigest: await bcrypt.hash(ACCOUNT_CURRENT_PASSWORD, 4),
    isAdmin: false,
    status: 'approved',
    githubHandle: null,
    ...overrides,
  } as User;
}

/**
 * Builds fresh `AccountService` collaborators with their default behavior
 * (the repository resolving the fixture user, availability passing, no
 * lockout, every other call resolving `undefined`) and the service wired to
 * them with the default-user feature disabled. The service uses a real
 * `UserUpdateService` over the repository mock.
 *
 * `rebuildService(double)` builds a new service over the current
 * collaborators with the given `DefaultUserService` double and reassigns
 * `harness.service`.
 *
 * @param userOverrides attributes replacing the fixture user's defaults.
 * @returns a fresh harness whose `service` is already built.
 */
export async function createAccountServiceHarness(userOverrides: Partial<User> = {}): Promise<AccountServiceHarness> {
  const user = await accountUser(userOverrides);

  const harness = {
    user,
    userRepository: {
      findOneBy: jest.fn().mockResolvedValue(user),
      save: jest.fn(async (entity) => entity),
    },
    authService: { assertAvailableForUpdate: jest.fn().mockResolvedValue(undefined) },
    abuseGuard: {
      isLockedOut: jest.fn().mockResolvedValue(false),
      registerFailure: jest.fn().mockResolvedValue(undefined),
      reset: jest.fn().mockResolvedValue(undefined),
    },
    tokenService: { revokeUserTokens: jest.fn().mockResolvedValue(undefined) },
    rebuildService(defaultUserService: DefaultUserServiceDouble): AccountService {
      harness.service = new AccountService(
        harness.userRepository as never,
        harness.authService as unknown as AuthService,
        new UserUpdateService(harness.userRepository as never),
        harness.abuseGuard as unknown as AccountEditAbuseGuardService,
        harness.tokenService as unknown as TokenService,
        asDefaultUserService(defaultUserService),
      );

      return harness.service;
    },
  } as AccountServiceHarness;

  harness.rebuildService(defaultUserServiceDouble());

  return harness;
}

/**
 * Registers a `beforeEach` that builds a fresh `AccountService` harness for
 * every test, and returns a harness object whose members are live getters
 * reading the current test's harness. Must be called inside a `describe` (or
 * at the top level of a spec file), never inside a test body.
 *
 * @param userOverrides attributes replacing the fixture user's defaults.
 * @returns a harness object whose properties always reflect the current test.
 */
export function useAccountServiceHarness(userOverrides: Partial<User> = {}): AccountServiceHarness {
  let harness: AccountServiceHarness;

  beforeEach(async () => {
    harness = await createAccountServiceHarness(userOverrides);
  });

  return {
    get user() {
      return harness.user;
    },
    get userRepository() {
      return harness.userRepository;
    },
    get authService() {
      return harness.authService;
    },
    get abuseGuard() {
      return harness.abuseGuard;
    },
    get tokenService() {
      return harness.tokenService;
    },
    get service() {
      return harness.service;
    },
    rebuildService(defaultUserService: DefaultUserServiceDouble): AccountService {
      return harness.rebuildService(defaultUserService);
    },
  };
}

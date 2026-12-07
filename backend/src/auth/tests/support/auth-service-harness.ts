import { EventEmitter2 } from '@nestjs/event-emitter';
import { AuthService } from '../../auth.service.js';
import { DefaultUserService } from '../../default-user.service.js';
import { RefreshToken } from '../../entities/refresh-token.entity.js';
import { User } from '../../entities/user.entity.js';
import { PasswordResetService } from '../../password-reset.service.js';
import { TokenService } from '../../token.service.js';
import { UserApprovalConfig } from '../../user-approval.config.js';
import { repoMock, RepoMock } from '../repo-mock.test-support.js';

/**
 * The `TokenService` stand-in used by the `AuthService` unit specs.
 */
export type TokenServiceDouble = {
  issueTokens: jest.Mock;
  hashToken: jest.Mock;
  revokeUserTokens: jest.Mock;
  revokeToken: jest.Mock;
  findActiveToken: jest.Mock;
};

/**
 * The `EventEmitter2` stand-in used by the `AuthService` unit specs.
 */
export type EventEmitterDouble = { emit: jest.Mock };

/**
 * The `PasswordResetService` stand-in used by the `AuthService` unit specs.
 */
export type PasswordResetServiceDouble = { recover: jest.Mock; resetPassword: jest.Mock };

/**
 * The `DefaultUserService` stand-in used by the `AuthService` unit specs.
 */
export type AutoLoginDouble = { autoLogin: jest.Mock };

/**
 * The collaborators and the service instance shared by every `AuthService`
 * unit spec. Every field is mutable so a spec can swap a collaborator (for
 * example `userApprovalConfig`) and rebuild the service with `buildService()`.
 */
export interface AuthServiceHarness {
  userRepository: RepoMock<User>;
  refreshTokenRepository: RepoMock<RefreshToken>;
  tokenService: TokenServiceDouble;
  eventEmitter: EventEmitterDouble;
  passwordResetService: PasswordResetServiceDouble;
  defaultUserService: AutoLoginDouble;
  userApprovalConfig: UserApprovalConfig;
  service: AuthService;
  buildService(): AuthService;
}

/**
 * An active (unrevoked, unexpired, regular-session) refresh-token row
 * belonging to user `1`.
 */
export const activeToken = {
  id: 10,
  userId: 1,
  revokedAt: null,
  expiresAt: new Date(Date.now() + 60_000),
  keepSignedIn: false,
  sessionUuid: 'session-uuid-1',
  startedAt: new Date('2026-10-01T00:00:00Z'),
};

/**
 * The session identity `activeToken` carries over to its rotated token.
 */
export const activeSession = { sessionUuid: activeToken.sessionUuid, startedAt: activeToken.startedAt };

/**
 * Builds a `TokenService` double whose `issueTokens` echoes the user with
 * `signed-access-token`/`new-refresh-token`, whose `hashToken` returns
 * `hashed:<token>`, whose revocations resolve `undefined` and whose
 * `findActiveToken` resolves `null`.
 *
 * @returns a fresh `TokenService` double.
 */
export function tokenServiceDouble(): TokenServiceDouble {
  return {
    issueTokens: jest.fn(async (user: User) => ({
      user,
      accessToken: 'signed-access-token',
      refreshToken: 'new-refresh-token',
    })),
    hashToken: jest.fn((token: string) => `hashed:${token}`),
    revokeUserTokens: jest.fn().mockResolvedValue(undefined),
    revokeToken: jest.fn().mockResolvedValue(undefined),
    findActiveToken: jest.fn().mockResolvedValue(null),
  };
}

/**
 * Builds fresh `AuthService` collaborators with their default behavior
 * (`refreshTokenRepository.update` resolving `{ affected: 1 }`,
 * `autoLogin` resolving `null`, approval not required) and the service
 * wired to them.
 *
 * @returns a fresh harness whose `service` is already built.
 */
export function buildAuthServiceHarness(): AuthServiceHarness {
  const refreshTokenRepository = repoMock<RefreshToken>();

  refreshTokenRepository.update.mockResolvedValue({ affected: 1 });

  const harness = {
    userRepository: repoMock<User>(),
    refreshTokenRepository,
    tokenService: tokenServiceDouble(),
    eventEmitter: { emit: jest.fn() },
    passwordResetService: { recover: jest.fn(), resetPassword: jest.fn() },
    defaultUserService: { autoLogin: jest.fn().mockResolvedValue(null) },
    userApprovalConfig: new UserApprovalConfig(false),
    buildService(): AuthService {
      return new AuthService(
        harness.userRepository as never,
        harness.refreshTokenRepository as never,
        harness.tokenService as unknown as TokenService,
        harness.eventEmitter as unknown as EventEmitter2,
        harness.passwordResetService as unknown as PasswordResetService,
        harness.defaultUserService as unknown as DefaultUserService,
        harness.userApprovalConfig,
      );
    },
  } as AuthServiceHarness;

  harness.service = harness.buildService();

  return harness;
}

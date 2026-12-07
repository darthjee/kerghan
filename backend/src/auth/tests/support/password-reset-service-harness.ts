import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  asDefaultUserService,
  defaultUserServiceDouble,
  DefaultUserServiceDouble,
} from './default-user-service-double.js';
import { PasswordResetToken } from '../../entities/password-reset-token.entity.js';
import { User } from '../../entities/user.entity.js';
import { PasswordResetService } from '../../password-reset.service.js';
import { repoMock, RepoMock } from '../repo-mock.test-support.js';

/**
 * The logger stand-in used by the `PasswordResetService` unit specs.
 */
export type PasswordResetLoggerDouble = {
  info: jest.Mock;
  debug: jest.Mock;
  warn: jest.Mock;
  error: jest.Mock;
};

/**
 * Collaborators a spec can swap when rebuilding the service with
 * `buildService()`: a different token repository (for example an in-memory
 * store) and/or a different `DefaultUserService` double.
 */
export type PasswordResetServiceOverrides = {
  tokenRepository?: unknown;
  defaultUserService?: DefaultUserServiceDouble;
};

/**
 * The collaborators and the service instance shared by every
 * `PasswordResetService` unit spec. Every field is mutable so a spec can
 * reconfigure a collaborator and build another service with `buildService()`.
 */
export interface PasswordResetServiceHarness {
  userRepository: RepoMock<User>;
  passwordResetTokenRepository: RepoMock<PasswordResetToken>;
  eventEmitter: { emit: jest.Mock };
  configService: { get: jest.Mock };
  logger: PasswordResetLoggerDouble;
  service: PasswordResetService;
  buildService(overrides?: PasswordResetServiceOverrides): PasswordResetService;
}

/**
 * The account most password-reset specs recover or issue a token for.
 */
export const passwordResetUser = { id: 1, username: 'darthjee', email: 'darthjee@example.com' } as User;

/**
 * Builds an active (unused, unexpired) password-reset token row with id `10`.
 *
 * @param userId the id of the user the token belongs to.
 * @param overrides attributes replacing the active defaults (for example an
 * `expiresAt` in the past or a non-null `usedAt`).
 * @returns a fresh token row.
 */
export function activePasswordResetToken(
  userId: number,
  overrides: Partial<PasswordResetToken> = {},
): Partial<PasswordResetToken> {
  return {
    id: 10,
    userId,
    usedAt: null,
    expiresAt: new Date(Date.now() + 60_000),
    ...overrides,
  };
}

/**
 * Builds a `ConfigService` double returning `http://localhost:3000` for
 * `FRONTEND_BASE_URL` and the given default value for any other key.
 *
 * @returns a fresh config double.
 */
export function passwordResetConfigDouble(): { get: jest.Mock } {
  return {
    get: jest.fn((key: string, defaultValue?: unknown) => {
      if (key === 'FRONTEND_BASE_URL') {
        return 'http://localhost:3000';
      }

      return defaultValue;
    }),
  };
}

/**
 * Builds fresh `PasswordResetService` collaborators (repository mocks, an
 * event emitter, a config double and a logger double) and the service wired
 * to them with the default-user feature disabled.
 *
 * `buildService(overrides)` builds a new service over the current
 * collaborators, swapping the token repository and/or the `DefaultUserService`
 * double when given. It returns the new service without reassigning
 * `harness.service`.
 *
 * @returns a fresh harness whose `service` is already built.
 */
export function createPasswordResetServiceHarness(): PasswordResetServiceHarness {
  const harness = {
    userRepository: repoMock<User>(),
    passwordResetTokenRepository: repoMock<PasswordResetToken>(),
    eventEmitter: { emit: jest.fn() },
    configService: passwordResetConfigDouble(),
    logger: { info: jest.fn(), debug: jest.fn(), warn: jest.fn(), error: jest.fn() },
    buildService(overrides: PasswordResetServiceOverrides = {}): PasswordResetService {
      return new PasswordResetService(
        harness.userRepository as never,
        (overrides.tokenRepository ?? harness.passwordResetTokenRepository) as never,
        harness.eventEmitter as unknown as EventEmitter2,
        harness.configService as unknown as ConfigService,
        harness.logger as never,
        asDefaultUserService(overrides.defaultUserService ?? defaultUserServiceDouble()),
      );
    },
  } as PasswordResetServiceHarness;

  harness.service = harness.buildService();

  return harness;
}

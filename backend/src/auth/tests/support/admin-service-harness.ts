import {
  asDefaultUserService,
  defaultUserServiceDouble,
  DefaultUserServiceDouble,
} from './default-user-service-double.js';
import { MailService } from '../../../mail/mail.service.js';
import { AdminService } from '../../admin.service.js';
import { AuthService } from '../../auth.service.js';
import { PasswordResetService } from '../../password-reset.service.js';
import { TokenService } from '../../token.service.js';
import { UserUpdateService } from '../../user-update.service.js';

/**
 * The user-repository stand-in used by the `AdminService` unit specs.
 */
export type AdminUserRepoMock = {
  find: jest.Mock;
  findOneBy: jest.Mock;
  update: jest.Mock;
};

/**
 * The collaborators and the service instance shared by every `AdminService`
 * unit spec. Every field is mutable so a spec can reconfigure a collaborator
 * and rebuild the service with `buildService()`.
 */
export interface AdminServiceHarness {
  userRepository: AdminUserRepoMock;
  authService: { assertAvailableForUpdate: jest.Mock };
  passwordResetService: { issueToken: jest.Mock };
  mailService: { sendEmailTemplate: jest.Mock };
  userUpdateService: { applyUserUpdate: jest.Mock };
  tokenService: { revokeUserTokens: jest.Mock };
  service: AdminService;
  buildService(defaultUserService?: DefaultUserServiceDouble): AdminService;
}

/**
 * Builds a user-repository double whose `find`, `findOneBy` and `update` are
 * bare `jest.fn()`s.
 *
 * @returns a fresh user-repository double.
 */
export function adminUserRepoMock(): AdminUserRepoMock {
  return {
    find: jest.fn(),
    findOneBy: jest.fn(),
    update: jest.fn(),
  };
}

/**
 * Builds fresh `AdminService` collaborators with their default behavior
 * (`assertAvailableForUpdate`, `applyUserUpdate` and `revokeUserTokens`
 * resolving `undefined`; everything else a bare `jest.fn()`) and the service
 * wired to them with the default-user feature disabled.
 *
 * `buildService(double)` rebuilds the service over the current collaborators
 * and also reassigns `harness.service`.
 *
 * @returns a fresh harness whose `service` is already built.
 */
export function buildAdminServiceHarness(): AdminServiceHarness {
  const harness = {
    userRepository: adminUserRepoMock(),
    authService: { assertAvailableForUpdate: jest.fn().mockResolvedValue(undefined) },
    passwordResetService: { issueToken: jest.fn() },
    mailService: { sendEmailTemplate: jest.fn() },
    userUpdateService: { applyUserUpdate: jest.fn().mockResolvedValue(undefined) },
    tokenService: { revokeUserTokens: jest.fn().mockResolvedValue(undefined) },
    buildService(defaultUserService: DefaultUserServiceDouble = defaultUserServiceDouble()): AdminService {
      harness.service = new AdminService(
        harness.userRepository as never,
        harness.authService as unknown as AuthService,
        harness.passwordResetService as unknown as PasswordResetService,
        harness.mailService as unknown as MailService,
        harness.userUpdateService as unknown as UserUpdateService,
        harness.tokenService as unknown as TokenService,
        asDefaultUserService(defaultUserService),
      );

      return harness.service;
    },
  } as AdminServiceHarness;

  harness.buildService();

  return harness;
}

import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { RepoMock, repoMock } from './authorization-request.service.test-support.js';
import { AuthorizationRequestAbuseGuardService } from '../authorization-request-abuse-guard.service.js';
import { AuthorizationRequestApprovalService } from '../authorization-request-approval.service.js';
import { AuthorizationRequest } from '../entities/authorization-request.entity.js';
import { User } from '../entities/user.entity.js';

/**
 * The set of collaborators and the approval service instance built for each test.
 */
export interface AuthorizationRequestApprovalServiceTestContext {
  authorizationRequestRepository: RepoMock<AuthorizationRequest>;
  userRepository: RepoMock<User>;
  eventEmitter: { emit: jest.Mock };
  configService: { get: jest.Mock };
  service: AuthorizationRequestApprovalService;
}

/**
 * Builds a fresh `AuthorizationRequestApprovalService` wired to mocked
 * collaborators and a real abuse guard over the mocked repository and config.
 *
 * @returns the mocked collaborators and the service instance under test.
 */
export function createAuthorizationRequestApprovalServiceTestContext(): AuthorizationRequestApprovalServiceTestContext {
  const authorizationRequestRepository = repoMock<AuthorizationRequest>();
  const userRepository = repoMock<User>();
  const eventEmitter = { emit: jest.fn() };
  const configService = { get: jest.fn().mockReturnValue(undefined) };

  const abuseGuard = new AuthorizationRequestAbuseGuardService(
    authorizationRequestRepository as never,
    configService as unknown as ConfigService,
  );

  const service = new AuthorizationRequestApprovalService(
    authorizationRequestRepository as never,
    userRepository as never,
    eventEmitter as unknown as EventEmitter2,
    abuseGuard,
  );

  return { authorizationRequestRepository, userRepository, eventEmitter, configService, service };
}

/**
 * Registers a `beforeEach` that builds a fresh approval-service test context for
 * every test, and returns a context object whose members are live getters
 * reading the current test's context. Must be called inside a `describe` (or at
 * the top level of a spec file), never inside a test body.
 *
 * @returns a context object whose properties always reflect the current test.
 */
export function useAuthorizationRequestApprovalServiceContext(): AuthorizationRequestApprovalServiceTestContext {
  let context: AuthorizationRequestApprovalServiceTestContext;

  beforeEach(() => {
    context = createAuthorizationRequestApprovalServiceTestContext();
  });

  return {
    get authorizationRequestRepository() {
      return context.authorizationRequestRepository;
    },
    get userRepository() {
      return context.userRepository;
    },
    get eventEmitter() {
      return context.eventEmitter;
    },
    get configService() {
      return context.configService;
    },
    get service() {
      return context.service;
    },
  };
}

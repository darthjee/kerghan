import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { AccountService } from '../../account.service.js';
import { AuthController } from '../../auth.controller.js';
import { AuthService } from '../../auth.service.js';
import { User } from '../../entities/user.entity.js';

/**
 * The `AuthService` stand-in used by the `AuthController` unit specs.
 */
export type AuthServiceMock = {
  login: jest.Mock;
  register: jest.Mock;
  refresh: jest.Mock;
  logout: jest.Mock;
  status: jest.Mock;
};

/**
 * The Express `Response` stand-in used by the `AuthController` unit specs.
 */
export type ResponseMock = jest.Mocked<Pick<Response, 'cookie' | 'set' | 'clearCookie'>>;

/**
 * The `ConfigService` stand-in used by the `AuthController` unit specs.
 */
export type ConfigServiceMock = { get: jest.Mock };

/**
 * The `AccountService` stand-in used by the `AuthController` unit specs.
 */
export type AccountServiceMock = { updateAccount: jest.Mock };

/**
 * The fixture user, the doubles and the controller builder shared by every
 * `AuthController` unit spec.
 */
export interface AuthControllerHarness {
  user: User;
  authService: AuthServiceMock;
  res: ResponseMock;
  buildController(options?: { configService?: ConfigServiceMock; accountService?: AccountServiceMock }): AuthController;
}

const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Builds the result the `AuthService` resolves on a successful login or
 * refresh: the user, the signed access token and a refresh token expiring in
 * seven days.
 *
 * @param user the authenticated user.
 * @returns a fresh authentication result.
 */
export function authResult(user: User): object {
  return {
    user,
    accessToken: 'signed-access-token',
    refreshToken: 'a-refresh-token',
    refreshTokenExpiresAt: new Date(Date.now() + REFRESH_TTL_MS),
  };
}

/**
 * Builds an `AuthService` double whose `login` resolves `authResult(user)`
 * and whose `logout` resolves `undefined`; `register`, `refresh` and
 * `status` are bare mocks.
 *
 * @param user the user `login` resolves with.
 * @returns a fresh `AuthService` double.
 */
function authServiceMock(user: User): AuthServiceMock {
  return {
    login: jest.fn().mockResolvedValue(authResult(user)),
    register: jest.fn(),
    refresh: jest.fn(),
    logout: jest.fn().mockResolvedValue(undefined),
    status: jest.fn(),
  };
}

/**
 * Builds a minimal Express `Request` carrying only the cookies, headers and
 * socket remote address the controller reads.
 *
 * @param cookies the request cookies.
 * @param options the request headers and socket remote address.
 * @param options.headers the request headers.
 * @param options.remoteAddress the socket remote address.
 * @returns the request double.
 */
export function requestWith(
  cookies: Record<string, string> = {},
  { headers = {}, remoteAddress = '127.0.0.1' }: { headers?: Record<string, string>; remoteAddress?: string } = {},
): Request {
  return { cookies, headers, socket: { remoteAddress } } as unknown as Request;
}

/**
 * Builds a `ConfigService` double whose `get` returns the default value it
 * is given.
 *
 * @returns a fresh `ConfigService` double.
 */
export function defaultConfigService(): ConfigServiceMock {
  return { get: jest.fn((_key: string, defaultValue: number) => defaultValue) };
}

/**
 * Builds an Express `Response` double exposing the `cookie`, `set` and
 * `clearCookie` mocks.
 *
 * @returns a fresh `Response` double.
 */
function responseMock(): ResponseMock {
  return {
    cookie: jest.fn(),
    set: jest.fn(),
    clearCookie: jest.fn(),
  } as never;
}

/**
 * Registers a `beforeEach` that builds a fresh fixture user (id `1`,
 * `darthjee`), `AuthService` double and `Response` double for every test, and
 * returns a harness object whose members are live getters reading the current
 * test's values. Must be called inside a `describe` (or at the top level of a
 * spec file), never inside a test body.
 *
 * `buildController` builds an `AuthController` over the current `authService`
 * and the given (or a default) `ConfigService` and `AccountService` doubles.
 *
 * @returns a harness object whose properties always reflect the current test.
 */
export function useAuthControllerHarness(): AuthControllerHarness {
  let user: User;
  let authService: AuthServiceMock;
  let res: ResponseMock;

  beforeEach(() => {
    user = { id: 1, username: 'darthjee', email: 'darthjee@example.com', isAdmin: false } as User;
    authService = authServiceMock(user);
    res = responseMock();
  });

  return {
    get user() {
      return user;
    },
    get authService() {
      return authService;
    },
    get res() {
      return res;
    },
    buildController(
      { configService = defaultConfigService(), accountService }: {
        configService?: ConfigServiceMock;
        accountService?: AccountServiceMock;
      } = {},
    ): AuthController {
      return new AuthController(
        authService as unknown as AuthService,
        configService as unknown as ConfigService,
        accountService as unknown as AccountService,
      );
    },
  };
}

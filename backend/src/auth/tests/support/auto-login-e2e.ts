import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { findSetCookie } from './auth-requests.js';
import { ENABLED_DEFAULT_USER, seedUser, useDefaultUserApp } from './default-user-e2e.js';
import { expectSessionCookiesCleared } from './session-requests.js';
import { DefaultUserSettings } from '../../default-user.config.js';
import { User } from '../../entities/user.entity.js';
import { ProtectedTestController } from '../auth.controller.e2e-test-support.js';

export const ALWAYS_AUTHENTICATED: Partial<DefaultUserSettings> = { ...ENABLED_DEFAULT_USER, alwaysAuthenticated: true };
export const REGULAR_TTL_S = 7 * 24 * 60 * 60;
export const ACCESS_TTL_S = 15 * 60;
export const SESSION_COOKIES = ['access_token', 'refresh_token', 'logged_in'];

// Issues `POST /auth/status.json` against `app` with the raw `cookies` list,
// adding `X-Forwarded-For` only when `forwardedFor` is given.
export function autoLoginStatus(app: INestApplication, cookies: string[] = [], forwardedFor?: string): request.Test {
  const req = request(app.getHttpServer()).post('/auth/status.json');

  if (forwardedFor) {
    req.set('X-Forwarded-For', forwardedFor);
  }

  return cookies.length > 0 ? req.set('Cookie', cookies) : req;
}

export function maxAgeOf(response: request.Response, name: string): number {
  return Number(/Max-Age=(\d+)/.exec(findSetCookie(response, name) ?? '')?.[1]);
}

export function expectLoggedOutResponse(response: request.Response): void {
  expect(response.body).toEqual({ loggedIn: false, isAdmin: false });
  expectSessionCookiesCleared(response);
}

// Strips the cookie value, `Max-Age` and `Expires` (all may differ between two
// issuances; `Max-Age` is asserted separately), keeping every other attribute
// in order.
export function cookieAttributes(response: request.Response, name: string): string {
  return (findSetCookie(response, name) ?? '')
    .split('; ')
    .slice(1)
    .filter((attribute) => !/^(Expires|Max-Age)=/.test(attribute))
    .join('; ');
}

// Registers a default-user app with always-authenticated on, the protected test
// controller and a seeded `darthjee`, returning the context plus accessors for
// both users.
export function useAlwaysAuthenticatedApp() {
  const ctx = useDefaultUserApp({
    defaultUserSettings: ALWAYS_AUTHENTICATED,
    controllers: [ProtectedTestController],
    beforeInit: async ({ userRepo }) => {
      await seedUser(userRepo, { username: 'darthjee', email: 'darthjee@example.com', password: 'my-password' });
    },
  });

  const findUser = (username: string): User => ctx.userRepo.rows.find((row) => row.username === username) as User;

  return {
    ctx,
    defaultUser: (): User => findUser('admin'),
    darthjee: (): User => findUser('darthjee'),
  };
}

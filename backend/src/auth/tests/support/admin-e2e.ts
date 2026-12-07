import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { loginCookie, registerUser } from './auth-requests.js';
import { User } from '../../entities/user.entity.js';

/**
 * Minimal view of the `useTestApp` context the admin helpers need.
 */
export interface AdminTestAppContext {
  readonly app: INestApplication;
  readonly userRepo: { rows: User[] };
}

/**
 * Getter-backed admin-caller state, refreshed before each test.
 */
export interface AdminCaller {
  /** The logged-in `obi-wan` admin's cookie. */
  readonly adminCookie: string;
  /** The id of the `darthjee` target user. */
  readonly targetUserId: number;
  /** Returns the current `darthjee` target row. */
  target(): User;
  /** Returns the current `obi-wan` admin row. */
  admin(): User;
  /** Sends `body` to `path` as the admin. */
  post(path: string, body?: object): request.Test;
}

/**
 * Registers `username`/`email` and logs them in.
 * @param app - The application under test.
 * @param username - The username to register.
 * @param email - The email to register.
 * @returns The `access_token` cookie pair of the new session.
 */
export async function registerAndLogin(app: INestApplication, username: string, email: string): Promise<string> {
  await registerUser(app, { username, email });

  return loginCookie(app, username);
}

/**
 * Finds the user row with `username`.
 * @param ctx - The `useTestApp` context.
 * @param username - The username to look up.
 * @returns The matching row.
 */
export function findUserByUsername(ctx: AdminTestAppContext, username: string): User {
  return ctx.userRepo.rows.find((row) => row.username === username)!;
}

/**
 * Registers a `beforeEach` that registers the `darthjee` target and the
 * `obi-wan` admin (flagged `isAdmin = true`), then logs the admin in. Must be
 * called synchronously inside a `describe` body, after `useTestApp`.
 * @param ctx - The `useTestApp` context.
 * @returns A getter-backed view of the admin caller, valid inside tests.
 */
export function useAdminCaller(ctx: AdminTestAppContext): AdminCaller {
  let adminCookie: string;
  let targetUserId: number;

  beforeEach(async () => {
    await registerUser(ctx.app, { username: 'darthjee', email: 'darthjee@example.com' });
    targetUserId = ctx.userRepo.rows[0].id as number;

    await registerUser(ctx.app, { username: 'obi-wan', email: 'obi-wan@example.com' });
    findUserByUsername(ctx, 'obi-wan').isAdmin = true;

    adminCookie = await loginCookie(ctx.app, 'obi-wan');
  });

  return {
    get adminCookie() {
      return adminCookie;
    },
    get targetUserId() {
      return targetUserId;
    },
    target: () => ctx.userRepo.rows.find((row) => row.id === targetUserId)!,
    admin: () => findUserByUsername(ctx, 'obi-wan'),
    post: (path: string, body: object = {}) =>
      request(ctx.app.getHttpServer()).post(path).set('Cookie', [adminCookie]).send(body),
  };
}

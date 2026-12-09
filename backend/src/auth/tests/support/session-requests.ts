import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { findSetCookie, refreshCookieFor } from './auth-requests.js';

// Issues `POST /auth/refresh.json` against `app` carrying `refreshToken` in the `refresh_token` cookie.
// Returns the un-awaited supertest `Test`, so callers can chain `.send(...)` or `.expect(status)`.
export function refreshRequest(app: INestApplication, refreshToken: string): request.Test {
  return request(app.getHttpServer()).post('/auth/refresh.json').set('Cookie', [refreshCookieFor(refreshToken)]);
}

// Issues `DELETE /auth/logoff.json` against `app`, sending the `refresh_token` cookie only when a token is given.
export function logoffRequest(app: INestApplication, refreshToken?: string): request.Test {
  const req = request(app.getHttpServer()).delete('/auth/logoff.json');

  return refreshToken ? req.set('Cookie', [refreshCookieFor(refreshToken)]) : req;
}

// Issues `POST /auth/status.json` against `app`, sending the `refresh_token` cookie only when a token is given.
export function statusRequest(app: INestApplication, refreshToken?: string): request.Test {
  const req = request(app.getHttpServer()).post('/auth/status.json');

  return refreshToken ? req.set('Cookie', [refreshCookieFor(refreshToken)]) : req;
}

// Asserts `response` clears the `access_token`, `refresh_token` and `logged_in` session cookies on their paths.
export function expectSessionCookiesCleared(response: request.Response): void {
  expect(findSetCookie(response, 'access_token')).toMatch(/^access_token=;.*Path=\/;/);
  expect(findSetCookie(response, 'refresh_token')).toMatch(/^refresh_token=;.*Path=\/auth;/);
  expect(findSetCookie(response, 'logged_in')).toMatch(/^logged_in=;.*Path=\/;/);
}

import { INestApplication } from '@nestjs/common';
import request from 'supertest';

// Issues `PATCH /auth/account.json` against `app` with `cookie` (one or many cookie strings) and `body`.
// Returns the un-awaited supertest `Test`, so callers can chain `.expect(status)`.
export function patchAccountRequest(
  app: INestApplication,
  cookie: string | string[],
  body: Record<string, unknown>,
): request.Test {
  return request(app.getHttpServer())
    .patch('/auth/account.json')
    .set('Cookie', Array.isArray(cookie) ? cookie : [cookie])
    .send(body);
}

// Sends `times` wrong-current-password account edits (each expected to answer 400) to reach the lockout threshold.
export async function exhaustAccountAttempts(app: INestApplication, cookie: string, times = 5): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    await patchAccountRequest(app, cookie, { currentPassword: 'wrong-password', username: 'new-username' }).expect(400);
  }
}

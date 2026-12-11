# Record the baseline and add the account request helpers

Before changing anything, record the baseline test count:

```bash
docker-compose run --rm kerghan_tests yarn test --json --testPathPattern 'auth\.controller\.account' --outputFile=/tmp/before.json
```

Keep its `numTotalTests`. Each `it.each` row counts as one test.

Then add `backend/src/auth/tests/support/account-requests.ts`, styled like `support/session-requests.ts` (a one-line comment per export, returning un-awaited `request.Test`s):

- `patchAccountRequest(app: INestApplication, cookie: string | string[], body: Record<string, unknown>): request.Test`. It does `request(app.getHttpServer()).patch('/auth/account.json').set('Cookie', Array.isArray(cookie) ? cookie : [cookie]).send(body)`, the exact behavior of the spec's local `patchAccount`.
- `exhaustAccountAttempts(app: INestApplication, cookie: string, times = 5): Promise<void>`. It runs `times` sequential `patchAccountRequest(app, cookie, { currentPassword: 'wrong-password', username: 'new-username' }).expect(400)` calls. Keep every `.expect(400)` and use the same body as the current loops at lines 116–120 and 346–350.

Add an entry right after the `session-requests.ts` entry in `docs/agents/modules/auth.md`. It names `account-requests.ts` as the shared e2e request builder for `PATCH /auth/account.json` (`patchAccountRequest`) and the lockout setup (`exhaustAccountAttempts`).

## Files to Change
- `backend/src/auth/tests/support/account-requests.ts`: new helper file.
- `docs/agents/modules/auth.md`: document the new helper.

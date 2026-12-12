# Extract auto-login test support

Create `backend/src/auth/tests/support/auto-login-e2e.ts`, at 300 lines or less. Move these from the spec, with unchanged behaviour:

- **Constants:** `ALWAYS_AUTHENTICATED`, `REGULAR_TTL_S`, `ACCESS_TTL_S`, `SESSION_COOKIES`.
- **`autoLoginStatus(app, cookies = [], forwardedFor?)`:** the current local `status` function, renamed so it doesn't clash with other names. `POST /auth/status.json`, with the optional `X-Forwarded-For` header and `Cookie` header.
- **Assertion helpers:** `maxAgeOf(response, name)`, `cookieAttributes(response, name)` (keep its explanatory comment) and `expectLoggedOutResponse(response)`. `expectLoggedOutResponse` must call `expectSessionCookiesCleared` imported from `./session-requests.js`.
- **`useAlwaysAuthenticatedApp()`:** wraps `useDefaultUserApp({ defaultUserSettings: ALWAYS_AUTHENTICATED, controllers: [ProtectedTestController], beforeInit: seed darthjee/darthjee@example.com/my-password })`. It returns the context plus `defaultUser()` and `darthjee()` accessors, or the spec files can define those accessors as one-liners from `ctx.userRepo`. Either way, the setup is identical to today's.

Drop the spec's local `expectSessionCookiesCleared`. Reuse `support/auth-requests.ts` (`findSetCookie`, etc.) and `support/default-user-e2e.ts` as they are.

## Files to Change
- `backend/src/auth/tests/support/auto-login-e2e.ts`: new module-local helper file.

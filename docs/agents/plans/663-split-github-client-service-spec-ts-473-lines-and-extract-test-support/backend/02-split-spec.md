# Split the spec by method

Replace `github-client.service.spec.ts` with three specs that import from `support/github-client-harness.ts`. Each spec keeps the original `describe` names, so test titles stay the same:

| New file | Content | Tests |
| --- | --- | --- |
| `github-client.service.get-user.spec.ts` | `describe('GithubClientService')` › `describe('getUser')` | 15 |
| `github-client.service.oauth.spec.ts` | `describe('GithubClientService')` › `describe('exchangeOauthCode')` and `describe('revokeOauthToken')` | 6 + 2 |
| `github-client.service.send.spec.ts` | `describe('send redirect option')`, including the "keeps every existing caller on redirect: 'error'" test that uses `GithubAppClientService` | 3 |

Move each `it` body as it is, with no changes to assertions, mocks or ordering. Then delete the original `github-client.service.spec.ts`. Each new file must stay at 300 lines or less. The `getUser` file is the largest, at about 190 lines plus imports and setup.

## Files to Change
- `backend/src/integrations/tests/github-client.service.get-user.spec.ts`: new, holds the `getUser` tests.
- `backend/src/integrations/tests/github-client.service.oauth.spec.ts`: new, holds the OAuth code exchange and token revocation tests.
- `backend/src/integrations/tests/github-client.service.send.spec.ts`: new, holds the `send` redirect option tests.
- `backend/src/integrations/tests/github-client.service.spec.ts`: deleted.

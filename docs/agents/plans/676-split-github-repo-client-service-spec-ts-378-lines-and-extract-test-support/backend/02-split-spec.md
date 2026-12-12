# Split the spec by concern

Move each group out of `github-repo-client.service.spec.ts`, word for word (same test names, bodies and assertions). Each new file opens with `describe('GithubRepoClientService', () => { const repo = useGithubRepoClient(); describe('<group>', ...) })`. That keeps the full Jest test names exactly as they are today. Inside the tests, swap `client` / `clock` for `repo.client` / `repo.clock` (or destructure them at the top of each test).

| New file | Moves | Approx. lines |
| --- | --- | --- |
| `github-repo-client.service.requests.spec.ts` | `requests`: its `beforeEach` that stubs a `Link: rel="next"` reply, the endpoint `it.each` with the full header check, and the 5 `it`s (Link URL never requested, `api.github.com` only, no `Authorization` without a token, handle URL-encoding, `If-None-Match`, non-positive page/githubId) | ~100 |
| `github-repo-client.service.bodies.spec.ts` | `bodies`: field mapping, `{ repositories }`, malformed entries, the unexpected-body `it.each`, non-JSON, 2 MiB and 64 KiB caps, just under the 2 MiB cap | ~95 |
| `github-repo-client.service.errors.spec.ts` | `error mapping`: the `listing`/`handle`/`repository` helpers, the status `it.each`, 401 without a credential, the two rate-limit `it.each`s (X-RateLimit-Reset, Retry-After with the `FakeClock`), null `resetAt`, headers-only rate limit, timeout/network `it.each`, never following a 3xx | ~100 |
| `github-repo-client.service.mint.spec.ts` | `mintInstallationToken`: the `JWT` canary, the exact-body/`Secret` test, permissions `it.each`, status `it.each`, mint timeout, malformed-201 `it.each`, over-cap `parseMintedToken(null)` | ~85 |
| `github-repo-response.spec.ts` | the top-level `classifyRepoResponse` and `hasNextLink` describes (pure functions, no harness except `START` for the `FakeClock`) | ~35 |

Then delete `github-repo-client.service.spec.ts`: nothing is left in it. Each file imports only what it uses (ESLint flags unused imports). Keep every security-relevant assertion in place:
- only `https://api.github.com` is called
- no `Authorization` header without a token
- `redirect: 'manual'`, and a single fetch on a 3xx to `evil.example.com`
- the 2 MiB and 64 KiB body caps
- rate limits read from headers only, never from the body
- the mint POST body exactly `{"permissions":{"metadata":"read"}}`
- the minted token is a `Secret`, and `JSON.stringify(minted)` contains no `CANARYcanary`

## Files to Change
- `backend/src/integrations/tests/github-repo-client.service.requests.spec.ts`: new, `requests` group.
- `backend/src/integrations/tests/github-repo-client.service.bodies.spec.ts`: new, `bodies` group.
- `backend/src/integrations/tests/github-repo-client.service.errors.spec.ts`: new, `error mapping` group.
- `backend/src/integrations/tests/github-repo-client.service.mint.spec.ts`: new, `mintInstallationToken` group.
- `backend/src/integrations/tests/github-repo-response.spec.ts`: new, `classifyRepoResponse` and `hasNextLink`.
- `backend/src/integrations/tests/github-repo-client.service.spec.ts`: deleted.

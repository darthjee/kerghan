# Listing operation

Add a `GET`-only listing of a repository's open issues:
`GET /repos/{owner}/{name}/issues?state=open&sort=created&direction=asc&per_page=100&page=N`, with a GitHub App token of `ISSUE_READ_PERMISSIONS`, through `GithubAuthenticatedRunner`, never following a redirect or a response address. Read `Link` only with `hasNextLink`.

- Cap: `ISSUE_LIST_MAX_BYTES = 100 * ISSUE_BODY_MAX_BYTES` (50 MiB).
- Each entry goes through `parseIssue`. An unparseable entry is dropped and only counted. Pull requests stay flagged (`isPullRequest`).
- Each entry also carries a `needsReconcile` hint: `true` with a `parent_issue_url`, or `issue_dependencies_summary` `blocked_by` or `total_blocked_by` above zero, or when those fields are absent.
- An over-size or non-array body is `unexpected`.

Tests: contract spec (URL, parameters, size cap, relationship fields, `Link` never followed), service spec, fake service support.

Relies on: [import.md](../../../specs/next-workable-issue/import.md#listing)

## Files to Change
- `backend/src/integrations/github-issue-client.service.ts` (or a new `github-issue-list-client.service.ts`, to stay under 300 lines) — the call.
- `backend/src/integrations/github-issue-request.ts`, `github-issue-response.ts` — request and page parsing.
- `backend/src/integrations/github/github-issue-results.ts`, `integrations-github.service.ts`, `../integrations-github.public.ts`, `integrations.module.ts` — `listOpenIssues(userId, integrationId, repo, page)`.
- `backend/src/integrations/tests/` — specs and `support/fake-integrations-github.service.ts`.

# GitHub operations
Add `getParentIssue` to `IntegrationsGithubService` and `addSubIssue`/`removeSubIssue` to `IntegrationsGithubIssueWriter`, following the dependency client. Each write sends a body of `sub_issue_id` only and addresses the **parent's** repository and number; `replace_parent` is never sent. Get mints `issues: read`, writes mint `issues: write`.

Extend the fake services and builders, and add a contract spec with the opt-in live mode (`KERGHAN_GITHUB_CONTRACT_LIVE=1`).

Relies on: [sub-issues.md](../../../specs/next-workable-issue/sub-issues.md#operations).

## Files to Change
- `backend/src/integrations/github-sub-issue-client.service.ts`, `github-sub-issue-request.ts` — requests and response mapping
- `backend/src/integrations/integrations-github.public.ts`, `integrations.module.ts`, `github/integrations-github.service.ts`, `github/integrations-github-issue-writer.service.ts`, `github/github-issue-results.ts` — exported operations and result types
- `backend/src/integrations/tests/` — fakes, builders, contract spec

# Split the spec by concern

Move each `describe` group, unchanged in content, into its own file. Each file has one top-level `describe('IssuesSyncService <concern> (real MySQL)', ...)`, the comment pointing at `docs/agents/modules/issues/sync.md#reconcile`, calls the helper from step 01, and imports only what it uses. Group-local helpers (`two` in the candidate walk, `RESET` in rate limits) stay in their file.

| File | Groups (current lines) |
|---|---|
| `issues-sync.service.reconcile.db-spec.ts` | the intruder, the L/B/G table (46–194) |
| `issues-sync.service.commit.db-spec.ts` | the commit (195–283) |
| `issues-sync.service.guards.db-spec.ts` | guards, including the E40 `it.each` (284–380) |
| `issues-sync.service.candidates.db-spec.ts` | the candidate walk (381–450) |
| `issues-sync.service.github-answers.db-spec.ts` | transient failures and exhaustion, 404/410 and the E22 probe, E65 rename (451–594) |
| `issues-sync.service.rate-limits.db-spec.ts` | rate limits (595–670) |
| `issues-sync.service.sync-failed.db-spec.ts` | sync_failed transitions (671–719) |
| `issues-sync.service.edge-cases.db-spec.ts` | edge cases not named by the tables (720–821) |

If a file comes out above 300 lines, split that group further (e.g. github-answers into transient and probe/rename). Then delete `issues-sync.service.db-spec.ts`.

Keep every `it` / `it.each` title and every `expect`; do not merge or weaken any case. Security-relevant ones to double-check: the intruder spec, "uses the project owner, not the link user_id", the candidate fallback and `credential_invalid`/`forbidden` reasons, and the rate-limit pause specs.

## Files to Change
- `backend/src/issues/tests/issues-sync.service.db-spec.ts` — deleted.
- `backend/src/issues/tests/issues-sync.service.{reconcile,commit,guards,candidates,github-answers,rate-limits,sync-failed,edge-cases}.db-spec.ts` — new, one per concern.

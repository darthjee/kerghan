# Issue: Split issues-sync.service.db-spec.ts (821 lines) and extract test support

## Description

`backend/src/issues/tests/issues-sync.service.db-spec.ts` has **821 lines**, which makes it hard to read, review and maintain. It covers the reconcile of `IssuesSyncService` on real MySQL with a scripted GitHub, in one top-level `describe` with 12 groups and 56 `it` blocks (plus several `it.each`).

Shrink it to files of **300 lines or less** (the backend ESLint `max-lines` limit for source files) by:

- **Splitting the spec by concern**: one file per scenario group, using the existing naming `<subject>.<concern>.db-spec.ts` (precedents: `auth/tests/authorization-request.service.<method>.spec.ts`, `issues/tests/issues.service.<method>.db-spec.ts`).
- **Extracting shared code** into `backend/src/issues/tests/support/`: repeated setup (harness, the local `world`/`run`/`state`/`calls`/`puts`/`scriptPut` closures), the shared time constants, and shared behaviors.

## Problem

Every split file needs the same setup that today lives as closures inside the single top-level `describe`: the `IssuesDbHarness` lifecycle (`buildIssuesDbHarness` / `close`), the `IssuesSyncService` lookup, the helpers `world`, `run`, `state`, `calls`, `puts`, `scriptPut`, and the dates `EARLIER`, `TM`, `LATER`, `PUT_AT`. Copying them into every file would duplicate code and drift.

## Expected Behavior

- No resulting spec or helper file is over 300 lines, and the original `issues-sync.service.db-spec.ts` is gone or at 300 lines or less.
- The number of tests (`it` / `it.each` cases) covering `IssuesSyncService` is the same before and after. The only exception is a duplicated case merged into a shared behavior, which the PR must call out.
- Every assertion is kept. In particular, security-relevant assertions (the intruder check that another user's data is never touched, the project owner rather than the link `user_id` being used for approval/candidates/GitHub calls, credential fallback and `credential_invalid`/`forbidden` reasons, rate-limit pauses) are neither dropped nor weakened.
- Backend coverage does not drop.
- If a new helper is meant for other specs to reuse, it is documented in `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/issues.md`.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).

## Solution

### Shared support

- Reuse the existing helpers first: `support/issues-db-harness.ts`, `support/sync-fixture.ts` (`buildSyncWorld`, `readState`, `scriptGet`, `githubCase`, `SYNC_*`), `support/intruder-baseline.ts`, `support/integration-refs.ts`, and `integrations/tests/support/github-builders.ts`. Sibling sub-issues of #653 may have added helpers already, so rebase on `main` first.
- Add one new helper (for example `support/reconcile-harness.ts`) that registers the `beforeAll`/`afterAll` harness lifecycle and exposes the `world`, `run`, `state`, `calls`, `puts` and `scriptPut` helpers plus the `EARLIER`/`TM`/`LATER`/`PUT_AT` dates, so each split file starts with one call. It may instead extend `support/sync-fixture.ts` as long as that file stays at 300 lines or less.
- Group-local helpers (`two` in the candidate walk, `RESET` in rate limits) stay in their file.

### Suggested split

The current `describe` groups map onto these files (line ranges from the current file; final names and grouping are the backend agent's call, as long as every file stays at 300 lines or less):

| File | Groups | Current lines |
|---|---|---|
| `issues-sync.service.reconcile.db-spec.ts` | the intruder, the L/B/G table | 46–194 |
| `issues-sync.service.commit.db-spec.ts` | the commit | 195–283 |
| `issues-sync.service.guards.db-spec.ts` | guards | 284–380 |
| `issues-sync.service.candidates.db-spec.ts` | the candidate walk | 381–450 |
| `issues-sync.service.github-answers.db-spec.ts` | transient failures and exhaustion, 404/410 and the E22 probe, E65 rename | 451–594 |
| `issues-sync.service.rate-limits.db-spec.ts` | rate limits | 595–670 |
| `issues-sync.service.sync-failed.db-spec.ts` | sync_failed transitions | 671–719 |
| `issues-sync.service.edge-cases.db-spec.ts` | edge cases not named by the tables | 720–821 |

Each file keeps the `(real MySQL)` suffix in its top-level `describe` name and the comment pointing to `docs/agents/modules/issues/sync.md#reconcile`.

### Rules

- Helpers stay module-local. Move one to `backend/src/core/tests/support/` only if this change actually needs it in two modules.
- New helpers go in `tests/support/<name>.ts` and must themselves stay at 300 lines or less. Existing root-level `*.test-support.ts` files are not moved.
- Only test code changes. The production code under test is not modified.

### Context

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.

## Benefits

- Each reconcile concern (table, commit, guards, candidates, GitHub answers, rate limits, failures, edge cases) can be read and reviewed on its own.
- One shared reconcile harness removes the closures that tie every test to a single file.
- The backend stays within the 300-line `max-lines` limit.

# Backend Plan: Resolve no-unused-vars findings

Main plan: [plan.md](plan.md)

## Shared contracts

None.

## Implementation Steps

### Step 1 — Remove the unused parameters

Drop `_raw`, `_secret` (with `_current` in the same `onDelete` signatures) and `_linkIds` from the
implementations, with their `@param` lines. The `IntegrationTypeStrategy` interface and the
`IssueSyncTrigger` abstract class keep their signatures: an implementation may declare fewer
parameters.

### Step 2 — Keep specs type-checking

Specs that call these methods on the concrete class with arguments would stop type-checking. Type
the subject by the interface (or abstract class) there, or drop the arguments.

## Files to Change

- `backend/src/integrations/types/github-app/github-app.strategy.ts` — `parseCredential`, `validate`, `onDelete`
- `backend/src/integrations/types/oauth-app/oauth-app.strategy.ts` — `parseCredential`
- `backend/src/integrations/types/pat/pat.strategy.ts` — `onDelete`
- `backend/src/issues/issue-sync-trigger.ts` — no-op `afterCommit`
- Affected specs under `backend/src/integrations/tests/`

## CI Checks

- `backend`: lint, build (type check) and tests through `docker-compose run` (see `.circleci/config.yml`)

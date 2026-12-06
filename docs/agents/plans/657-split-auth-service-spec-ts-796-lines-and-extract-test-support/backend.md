# Plan: Split auth.service.spec.ts (796 lines) and extract test support

Issue: [657-split-auth-service-spec-ts-796-lines-and-extract-test-support.md](../../issues/657-split-auth-service-spec-ts-796-lines-and-extract-test-support.md)

## Overview
Split the `AuthService` unit spec by method into five files under `backend/src/auth/tests/`. Extract the shared doubles, builder and fixtures into `tests/support/auth-service-harness.ts`. Keep all 62 tests and every assertion. Update `docs/agents/modules/auth.md`, which still points at the old file.

## Context
- `auth.service.spec.ts` has one root `describe('AuthService')`. Its first ~88 lines are shared setup:
  - `RepoMock`s for `User` and `RefreshToken` (from `repo-mock.test-support.ts`); `refreshTokenRepository.update` resolves `{ affected: 1 }`.
  - A `tokenService` double with `issueTokens`, `hashToken`, `revokeUserTokens`, `revokeToken` and `findActiveToken`, plus `eventEmitter`, `passwordResetService` and `defaultUserService` doubles.
  - `userApprovalConfig = new UserApprovalConfig(false)` and `buildService()`.
  - The `activeToken`/`activeSession` fixtures.
  - `stubExpiredRefreshToken`/`stubRevokedRefreshToken`, which are only used by `refresh`.
- Method groups, with approximate line ranges: `login` 89–208, `recover` 210–218, `register` 220–339, `assertAvailableForUpdate` 341–368, `refresh` 370–578, `logout` 580–594, `resetPassword` 596–631, `status` 633–796.
- `register` specs mutate `userApprovalConfig` (approval-required case), so the harness must expose it in a way those specs can still override before the service is built, or let them rebuild the service.
- Precedents: `authorization-request.service.<method>.spec.ts` with `authorization-request.service.test-support.ts`, and the `tests/support/` helpers such as `default-user-service-double.ts`.
- ESLint `max-lines` (300, warn) is **off** for `*.spec.ts`, so the spec files' 300-line cap is a manual check. It does apply to `tests/support/*.ts`, which must also follow the repo's JSDoc lint rules.

## Steps

- [01 — Extract the AuthService harness](backend/01-extract-harness.md)
- [02 — Split the spec by method](backend/02-split-spec.md)
- [03 — Update docs and verify](backend/03-docs-and-verify.md)

## CI Checks
- `backend`: `docker-compose run --rm kerghan_tests yarn lint` (CI job: `backend_checks`)
- `backend`: `docker-compose run --rm kerghan_tests yarn test` (CI job: `backend_tests`, coverage)
- `backend`: `docker-compose run --rm kerghan_db_tests` (CI job: `backend_db_tests`)

## Notes
- Never run `yarn`/`node` on the host; always go through `docker-compose`.
- Rebase on `main` first: sibling sub-issues of Epic #653 may have added reusable helpers to `auth/tests/support/`.
- Do not modify `backend/src/auth/auth.service.ts` or any other production file.
- If a duplicated case is merged into a shared behavior and the `it` count changes, the PR must call it out explicitly.

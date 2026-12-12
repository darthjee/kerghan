# Issue: Split default-user.config.spec.ts (364 lines) and extract test support

## Description

`backend/src/auth/tests/default-user.config.spec.ts` has **364 lines**, which makes it hard to read, review and maintain. Shrink it to files of **300 lines or less** (the backend ESLint `max-lines` limit for source files) by:

- **Splitting the spec by concern**, using the existing naming `<subject>.<concern>.spec.ts` (precedent: `auth/tests/authorization-request.service.<method>.spec.ts`).
- **Extracting the shared setup** into `backend/src/auth/tests/support/`.

Rules:

- Reuse an existing helper in `backend/src/auth/tests/support/` (or an existing `*.test-support.ts`) before adding a new one. Sibling sub-issues of #653 may have added helpers already, so rebase on `main` first.
- Helpers stay module-local. Move one to `backend/src/core/tests/support/` only if this change actually needs it in two modules.
- New helpers go in `tests/support/<name>.ts` and must themselves stay at 300 lines or less. Existing root-level `*.test-support.ts` files are not moved.
- Only test code changes. The production code under test is not modified.

## Context

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.

The spec is a plain unit spec (no Nest module, no DB). Its top 35 lines are local helpers that every block uses: the `Values` type, `SECRET`, `VALID`, `fakeConfigService`, `build`, `errorOf` and `allowlist`. The rest is 7 `describe` blocks under `DefaultUserConfig`: `isEnabled`, `values`, `validation when enabled`, `when disabled`, `production guard`, `isIpAllowed` and `allowedIps`.

## Solution

Suggested split (the implementer may change the grouping, as long as every file stays at 300 lines or less):

| New spec | Blocks moved | Approx. lines |
| --- | --- | --- |
| `default-user.config.values.spec.ts` | `isEnabled`, `values` | ~70 |
| `default-user.config.validation.spec.ts` | `validation when enabled`, `when disabled`, `production guard` | ~180 |
| `default-user.config.allowlist.spec.ts` | `isIpAllowed`, `allowedIps` | ~100 |

Each new spec keeps the outer `describe('DefaultUserConfig', ...)` wrapper, so test names stay the same.

The shared setup moves to a new `backend/src/auth/tests/support/default-user-config.ts`, which exports `Values`, `VALID`, `fakeConfigService`, `build`, `errorOf` and `allowlist`. Instead of redefining `SECRET`, reuse `DEFAULT_USER_PASSWORD` from the existing `tests/support/default-user-service-harness.ts`, which has the same value (`Sup3r-Secret-Pa$$`). The `BlockList` mocks (`jest.spyOn` plus `afterEach(() => jest.restoreAllMocks())`) stay inline in the specs that use them.

The original `default-user.config.spec.ts` is deleted.

## Acceptance criteria

- No resulting spec or helper file is over 300 lines, and the original `default-user.config.spec.ts` is gone.
- The number of tests (`it` / `it.each` cases) covering `DefaultUserConfig` is the same before and after. The only exception is a duplicated case merged into a shared behavior, which the PR must call out.
- Every assertion is kept. The security-relevant ones in particular are neither dropped nor weakened: the production guard (`ALLOW_IN_PRODUCTION`), the IP allowlist (`isIpAllowed`, `allowedIps`, the loopback fallback, malformed and zone-scoped entries), the password minimum length, and the check that error messages never contain the password.
- Backend coverage does not drop.
- If the new helper is meant for other specs to reuse, it is documented in `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/auth.md`.
- Lint and unit specs pass, run through `docker-compose` (never on the host).

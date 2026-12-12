# Backend Plan: Split default-user.config.spec.ts (364 lines) and extract test support

Main plan: [plan.md](plan.md)

## Overview

`backend/src/auth/tests/default-user.config.spec.ts` (364 lines) is a plain unit spec for `DefaultUserConfig`, with no Nest module and no DB. It gets split into three specs, each 300 lines or less, and its 35 lines of local helpers move to `backend/src/auth/tests/support/`. Only test code changes.

## Context

The current file has:

- **Lines 1–35: local helpers.** The `Values` type, `SECRET`, `VALID`, `fakeConfigService`, `build`, `errorOf` and `allowlist`.
- **Lines 37–363: blocks under `describe('DefaultUserConfig')`.**
  - `isEnabled` (38–70) and `values` (72–98).
  - `validation when enabled` (100–209): this block holds the `BlockList` `jest.spyOn` mocks and the check that error messages never contain the password.
  - `when disabled` (211–249): this block holds the other `BlockList` mock.
  - `production guard` (251–271).
  - `isIpAllowed` (273–328) and `allowedIps` (330–362).

`tests/support/default-user-service-harness.ts` already exports `DEFAULT_USER_PASSWORD = 'Sup3r-Secret-Pa$$'`, the same value as the spec's local `SECRET`.

## Steps

- [01 — Extract the shared config builders](backend/01-extract-config-builders.md)
- [02 — Split the spec into three concern specs](backend/02-split-spec.md)
- [03 — Verify the counts and run the checks](backend/03-verify.md)

## CI Checks

- `backend`: `docker-compose run --rm kerghan_tests yarn lint` and `docker-compose run --rm kerghan_tests yarn test` (CI job: `backend_tests`).
- `backend_db_tests` does not cover this spec. It is a plain unit spec, so this change has no db specs to run.

## Notes

- Every spec keeps the outer `describe('DefaultUserConfig', ...)`, so the full test names do not change.
- The `afterEach(() => jest.restoreAllMocks())` stays with the `BlockList` mocks that rely on it. Do not hoist it into the helper.
- Do not merge or drop any `it` / `it.each` case. The security-relevant cases must survive unchanged: the production guard, the IP allowlist (loopback fallback, malformed and zone-scoped entries), the password minimum length, and the check that error messages never contain the password.
- The helper is specific to `DefaultUserConfig`, so it does not need an entry in `docs/agents/architecture/backend/testing.md` unless the implementer expects other specs to reuse it.

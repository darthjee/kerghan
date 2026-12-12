# Backend Plan: Split integrations.service.test-connection.spec.ts (305 lines) and extract test support

Main plan: [plan.md](plan.md)

## Overview
`backend/src/integrations/tests/integrations.service.test-connection.spec.ts` (305 lines, 21 `it` blocks counted as written, with one `it.each` of 3 rows) is split into two specs of 300 lines or less each. The shared setup moves to `tests/support/`, building on the helpers sibling specs already use (`support/integrations-service-spec.ts`). The production code is not touched.

## Context
- The spec's `beforeEach` builds a harness, creates a PAT integration for `USER = 7` with `CANARY_CLASSIC`, clears `lastTestedAt` and resets the fake GitHub. Its `afterEach` asserts that `logger.warn` calls never contain `CANARY_FRAGMENT`.
- The spec defines its own local `httpError`, a duplicate of the one exported from `support/integrations-service-spec.ts`.
- `support/integrations-service-spec.ts` already exports `USER`, `envelope()`, `httpError()`, `expectNoCanary()` and `useIntegrationsServiceHarness()`. The last one registers a fresh-harness `beforeEach` and a stricter canary `afterEach` (warn, error and info logger calls plus stored row fields). `integrations.service.create.spec.ts`, `create-failures.spec.ts` and `replace-credential.spec.ts` use it already.
- The "encrypt a payload with a given encryption service and write it onto the row" pattern appears twice (lines 176–182 and 199–207).

## Implementation Steps

### Step 1 — Add a test-connection setup helper
Create `backend/src/integrations/tests/support/integrations-test-connection-spec.ts` (well under 300 lines), reusing `support/integrations-service-spec.ts` rather than duplicating it:
- `useTestConnectionHarness()`: calls `useIntegrationsServiceHarness()`, then registers a `beforeEach` that creates the integration with `envelope()` for `USER`, sets `rows[0].lastTestedAt = null` and calls `github.reset()`. It returns getters for the current harness and the created `uuid`, for example `{ harness: () => IntegrationsHarness, uuid: () => string }`.
- `storeEncrypted(row, encryption, payload)`: encrypts `new Secret(payload)` with `{ uuid: row.uuid, type: row.type }` and assigns `secretKeyId`/`secretIv`/`secretAuthTag`/`secretCiphertext` onto the row, returning the encrypted envelope so the caller can read `keyId`. Import `Secret` statically from `../../secret.js`; the dynamic `await import` in the current spec is not needed.

The shared `afterEach` is stricter than the original warn-only check, so this tightens the canary assertion and drops nothing. The re-encryption block's own `logger.info` check becomes redundant with it, but keep it anyway, so that no assertion is removed.

### Step 2 — Split the spec into two files and delete the original
Both files use `useTestConnectionHarness()`, plus `httpError`/`USER` from `support/integrations-service-spec.ts`. They drop the local `httpError` copy and the inline `beforeEach`/`afterEach`. Every `it` body and assertion is kept verbatim except for reading `harness`/`uuid` through the getters (for example, assign them in a top-level `beforeEach`, the way `replace-credential.spec.ts` does).

- `integrations.service.test-connection.outcomes.spec.ts`, `describe('IntegrationsService (test connection: outcomes)')`: original lines 45–154, with the accepted/active case, invalid/bad_credentials, insufficient_permissions, expired, invalid→active, the `it.each` transient_error table (3 rows), the retry delay, the cooldown 429, the concurrent single call and the foreign-uuid 404. That makes 9 `it` + 1 `it.each`.
- `integrations.service.test-connection.keys.spec.ts`, `describe('IntegrationsService (test connection: keys)')`: original lines 156–304, with the key-id mismatch, the tampered ciphertext, the type-shape mismatch (now through `storeEncrypted` with `harness.encryption`), the recovery of an undecryptable row, the whole `lazy re-encryption of a row stored under a previous key` describe (its `beforeEach` through `storeEncrypted` with `harness.previousEncryption`, plus `expectRewrittenUnderCurrentKey` kept local to the describe, 6 `it`), and the two "does not rewrite" cases. That makes 12 `it`.
- Delete `integrations.service.test-connection.spec.ts`.

The total stays at 21 `it` declarations + 1 `it.each` (3 cases), so 23 executed tests, the same as before. No cases are merged.

## Files to Change
- `backend/src/integrations/tests/support/integrations-test-connection-spec.ts`: new shared setup (`useTestConnectionHarness`, `storeEncrypted`).
- `backend/src/integrations/tests/integrations.service.test-connection.outcomes.spec.ts`: new, the outcome/cooldown/concurrency/404 cases.
- `backend/src/integrations/tests/integrations.service.test-connection.keys.spec.ts`: new, the decryption and key-rotation cases.
- `backend/src/integrations/tests/integrations.service.test-connection.spec.ts`: deleted.

## CI Checks
- `backend`: `docker-compose run --rm kerghan_tests yarn lint` (backend ESLint, including `max-lines`)
- `backend`: `docker-compose run --rm kerghan_tests yarn coverage` (CI job: `backend_tests`). Compare the executed test count for the two new files with the original (23), and check that coverage does not drop.

## Notes
- Before starting, rebase on `main`: sibling sub-issues of #653 may have changed `support/integrations-service-spec.ts`. Reuse whatever is there.
- The new helper is local to these two specs, so no docs update is required. If it is broadened for other specs, document it in `docs/agents/modules/integrations.md` or `docs/agents/architecture/backend/testing.md`.
- Security-relevant assertions to preserve explicitly: the canary checks on the response (`JSON.stringify(response)`) and on the logs, `secretHint: null` on undecryptable rows, the cooldown 429 with no GitHub call, the 404 for a foreign uuid during the cooldown, and the rewrite skip on a concurrent key change.
- If the `kerghan_tests` service name differs for backend lint, use the backend service defined in `docker-compose.yml`.

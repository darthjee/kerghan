# Issue: Split integrations.service.create.spec.ts (392 lines) and extract test support

## Description

`backend/src/integrations/tests/integrations.service.create.spec.ts` has **392 lines**, which makes it hard to read, review and maintain. Shrink it to files of **300 lines or less** (the backend ESLint `max-lines` limit for source files) by:

- **Splitting the spec by concern**: one file per method, endpoint or scenario group, using the existing naming `<subject>.<concern>.spec.ts` / `<subject>.<concern>.e2e-spec.ts` / `<subject>.<concern>.db-spec.ts` (precedents: `auth/tests/authorization-request.service.<method>.spec.ts`, `auth/tests/auth.controller.<area>.e2e-spec.ts`).
- **Extracting shared code** into `backend/src/integrations/tests/support/`: repeated setup (module/app builders, harnesses), factories/builders, fixtures and shared behaviors (reusable `it`/`describe` blocks).

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.

## Problem

The spec mixes three concerns in one 392-line file, over the 300-line `max-lines` limit:

- `create` happy path and validation;
- `create` failures and the abuse guard;
- `replaceCredential`.

It also keeps local helpers (`USER`, `envelope`, `httpError`, `expectNoCanary`, the strict canary `afterEach`) that every new spec would otherwise copy.

## Expected Behavior

- No resulting spec or helper file is over 300 lines, and the original `integrations.service.create.spec.ts` is gone or at 300 lines or less.
- The number of tests (`it` blocks) covering the subject is the same before and after. The only exception is a duplicated case merged into a shared behavior, which the PR must call out.
- Every assertion is kept. In particular, security-relevant assertions (credential masking/`secretHint`, CSRF, cookies, session/authorization flow, abuse guards, rate limits) are neither dropped nor weakened.
- Backend coverage does not drop.
- If a new helper is meant for other specs to reuse, it is documented in `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/integrations.md`.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).

## Solution

### Rules

- Reuse an existing helper in `backend/src/integrations/tests/support/` (or an existing `*.test-support.ts`) before adding a new one. Sibling sub-issues of #653 may have added helpers already, so rebase on `main` first.
- Helpers stay module-local. Move one to `backend/src/core/tests/support/` only if this change actually needs it in two modules.
- New helpers go in `tests/support/<name>.ts` and must themselves stay at 300 lines or less. Existing root-level `*.test-support.ts` files are not moved.
- Only test code changes. The production code under test is not modified.

### Scope boundaries

- In scope: `integrations.service.create.spec.ts` only, plus the new support file and its docs.
- Out of scope: `integrations.service.manage.spec.ts` and `integrations.service.test-connection.spec.ts`. They carry near-duplicates of `httpError`/`envelope` (`statusOf`, a looser `httpError`), but they are under the limit, and rewiring them would widen the diff beyond this sub-issue. They may adopt the new helper later.

### Proposed split

| File | Content | Source lines (today) |
|---|---|---|
| `integrations.service.create.spec.ts` (kept) | `create`: happy path, stored expiry, unsupported flow, bad credential, 423 while locked, the cap (21st create, concurrent creates, cap from config), label conflicts and identity isolation, **plus** "answers 409 when a parallel create wins the label race" (a label conflict, so it belongs with the other label tests) | 57–194, 303–315 |
| `integrations.service.create-failures.spec.ts` (new) | `create` failures and the abuse guard: the `it.each` of GitHub rejections, rate-limit retry delay, cool-off trip/reset, concurrent failed creates, non-domain error pass-through, max-attempts burst, transient reservation give-back, expired cool-off re-lock | 195–302 |
| `integrations.service.replace-credential.spec.ts` (new) | `replaceCredential`: its `beforeEach` and its 4 tests | 318–392 |
| `support/integrations-service-spec.ts` (new) | `USER`, `envelope(overrides)`, `httpError(promise)` (keeps the `toBeInstanceOf(HttpException)` check), `expectNoCanary(value)`, and a `useIntegrationsServiceHarness()` hook that builds the harness in `beforeEach` and registers the canary `afterEach` (logger warn/error/info calls and the stored rows' `metadata`, `secretHint`, `githubLogin`, `label`) | 1–55 |

Each spec keeps a top-level describe named `IntegrationsService (<concern>)`, e.g. `IntegrationsService (create)`, `IntegrationsService (create failures)`, `IntegrationsService (replace credential)`. Every resulting file is expected well under 300 lines (roughly 175 / 140 / 100 / 60).

Alternatives considered:

- Split only `replaceCredential` out: leaves `create` at ~300 lines with no headroom; rejected.
- Split by HTTP status/error code: scatters related abuse-guard scenarios across files; rejected in favour of split by concern.
- Put the helpers in `integrations-harness.ts`: it is a harness builder, and mixing assertion helpers in would blur it; a dedicated service-spec helper file mirrors the `github-app-flow-helpers.ts` precedent.

### Edge cases

- The strict canary `afterEach` must run in **every** resulting spec, identical to today; the `useIntegrationsServiceHarness()` hook is the single place it lives, so no file can forget it.
- Tests that monkey-patch `harness.repo.save` or rely on `LOCK_OWNER_ROW_SQL` / parallel bursts move verbatim; each spec builds a fresh harness per test, so there is no cross-file state.

### Testing strategy

- Count tests at runtime (Jest's reported total for the subject, where the `it.each` counts as 6) and in source (`it`/`it.each` blocks); both must match before and after, stated in the PR.
- Run lint and backend unit specs through `docker-compose`; coverage must not drop.

### Security considerations

Assertions to keep verbatim: canary/`CANARY_FRAGMENT` absence in errors, logs and rows; `secretHint` and the allowlisted response shape; fresh IV on re-encryption; cool-off (423) and counted-failure rules; the integration cap (409) including the in-lock recheck; 404 for a foreign uuid before payload/cool-off validation.

### Docs

Document `support/integrations-service-spec.ts` in `docs/agents/modules/integrations.md` next to the existing test-support paragraphs (as done for `github-app-flow-helpers.ts`).

## Benefits

- Smaller specs, each covering one concern, that are easier to review.
- One shared canary guard that no new spec can forget.
- Progress on Epic #653.

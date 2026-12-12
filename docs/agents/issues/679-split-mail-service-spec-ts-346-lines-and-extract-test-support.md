# Issue: Split mail.service.spec.ts (346 lines) and extract test support

## Description
`backend/src/mail/tests/mail.service.spec.ts` has **346 lines**, above the backend ESLint `max-lines` limit of **300** for source files. Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.

## Problem
The spec packs everything into one file:

- ~70 lines of module-level fixtures (`enabledConfig`, `disabledConfig`, `validParams`, `templates`, `templateParams`, `entryPoints`) plus a shared harness (`deliver`/`methods`/`logger` mocks and `makeService`).
- A `describe.each(entryPoints)` block of shared behaviors that runs against both public entry points (enabled/disabled, unknown method, delivery failure log redaction).
- `sendEmail`-specific scenarios (from fallback, delivery rejection, rejected recipient, blank `to`, header-injection guard).
- `sendEmailTemplate`-specific scenarios (rendering, unknown template, missing variable, header-injection guard on the rendered subject, disabled short-circuit before rendering).

At this size it is hard to read, review and maintain.

## Expected Behavior
- No resulting spec or helper file is over 300 lines, and the original `mail.service.spec.ts` is gone or at 300 lines or less.
- The number of tests covering `MailService` is the same before and after, counting each `describe.each` expansion. The only exception is a duplicated case merged into a shared behavior, which the PR must call out.
- Every assertion is kept. In particular, security-relevant ones (bodies not leaked into logs, the header-injection guard, recipient rejection) are neither dropped nor weakened.
- Backend coverage does not drop.
- Only test code changes. The production code under test is not modified.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).

## Solution
Split by concern, following the `<subject>.<concern>.spec.ts` naming (precedent: `auth/tests/authorization-request.service.<method>.spec.ts`):

- `backend/src/mail/tests/support/mail-service-harness.ts` (new): the shared fixtures (`enabledConfig`, `disabledConfig`, `validParams`, `templates`, `templateParams`, `entryPoints`) and a harness that creates fresh `deliver`/`methods`/`logger` mocks in a `beforeEach`, restores mocks in an `afterEach` and exposes `makeService(config, methods?, templates?)`.
- `mail.service.entry-points.spec.ts`: the `describe.each(entryPoints)` shared behaviors.
- `mail.service.send-email.spec.ts`: the `sendEmail` scenarios.
- `mail.service.send-email-template.spec.ts`: the `sendEmailTemplate` scenarios.

Rules:

- Rebase on `main` first. Reuse an existing helper in `backend/src/mail/tests/support/` (or an existing `*.test-support.ts`) before adding a new one, since sibling sub-issues of #653 may have added some.
- Helpers stay module-local. Move one to `backend/src/core/tests/support/` only if this change actually needs it in two modules.
- New helpers must also stay at 300 lines or less. Existing root-level `*.test-support.ts` files are not moved.
- If the harness is meant for reuse by other mail specs, document it in `docs/agents/modules/mail.md` (or `docs/agents/architecture/backend/testing.md`).

## Benefits
- The mail service spec complies with the backend `max-lines` limit.
- Each file covers one concern, which makes reviews and failures easier to read.
- The mail fixtures and harness can be reused by future mail specs.

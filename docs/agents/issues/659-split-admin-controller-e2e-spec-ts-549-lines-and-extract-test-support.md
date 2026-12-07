# Issue: Split admin.controller.e2e-spec.ts (549 lines) and extract test support

## Description

`backend/src/auth/tests/admin.controller.e2e-spec.ts` has **549 lines**, which makes it hard to read, review and maintain. Shrink it to files of **300 lines or less** (the backend ESLint `max-lines` limit for source files) by splitting it by endpoint group and extracting the shared admin-caller setup into `backend/src/auth/tests/support/`.

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.

## Problem

The spec holds every AdminController e2e case in one file: the access checks (unauthenticated → 401, non-admin → 403), then, under one large `when the caller is an admin` block, search, approve, deny, "other admin routes on a denied user", recovery-link, send-recovery-email and edit. The admin-caller setup (register a target user and an admin user, flag the admin, log it in, and a `post(path, body)` helper that sends with the admin cookie) and the `registerAndLogin` helper live inline, so they cannot be reused by split files.

## Expected Behavior

- No resulting spec or helper file is over 300 lines, and the original `admin.controller.e2e-spec.ts` is gone or at 300 lines or less.
- The number of tests (`it` blocks, counting each `it.each` row) covering AdminController is the same before and after. The only exception is a duplicated case merged into a shared behavior, which the PR must call out.
- Every assertion is kept. In particular, security-relevant assertions are neither dropped nor weakened: the 401/403 access checks (including "changing nothing" for non-admins), the `X-Skip-Cache` header checks, "no secret fields" in the search response, refresh-token revocation with `admin_denied` on deny, `CANNOT_DENY_SELF`, the denied user being rejected on the next request, and `githubHandle` never being written or exposed.
- Backend coverage does not drop.
- If the new helper is meant for other specs to reuse, it is documented in `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/auth.md`.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).

## Solution

Split by endpoint group, following the existing `<subject>.<concern>.e2e-spec.ts` naming (precedents: `auth/tests/auth.controller.<area>.e2e-spec.ts`, `auth/tests/admin.controller.default-user.e2e-spec.ts`). Suggested split (the implementer may adjust it as long as the rules below hold):

- `admin.controller.access.e2e-spec.ts`: the unauthenticated (401) and authenticated non-admin (403) blocks.
- `admin.controller.search.e2e-spec.ts`: `POST /admin/users/search.json`.
- `admin.controller.approve-deny.e2e-spec.ts`: `approve.json`, `deny.json`, and "other admin routes on a denied user".
- `admin.controller.recovery.e2e-spec.ts`: `recovery-link.json` and `send-recovery-email.json`.
- `admin.controller.edit.e2e-spec.ts`: `edit.json`, including the `githubHandle` cases.

The existing `admin.controller.default-user.e2e-spec.ts` stays as it is.

Extract the shared code into a new `backend/src/auth/tests/support/admin-e2e.ts` (name indicative): the admin-caller setup (target user + admin user, admin cookie, target user id) and the authenticated `post` helper, plus `registerAndLogin` if more than one file needs it. It builds on the existing `useTestApp`, `registerUser` and `loginCookie` from `auth.controller.e2e-test-support.ts` and `expectErrorBody` from `support/error-body.ts`.

Rules:

- Reuse an existing helper in `backend/src/auth/tests/support/` (or an existing `*.test-support.ts`) before adding a new one. Sibling sub-issues of #653 may have added helpers already, so rebase on `main` first.
- Helpers stay module-local. Move one to `backend/src/core/tests/support/` only if this change actually needs it in two modules.
- New helpers go in `tests/support/<name>.ts` and must themselves stay at 300 lines or less. Existing root-level `*.test-support.ts` files are not moved.
- Only test code changes. The production code under test is not modified.

## Benefits

Smaller, focused spec files that are easier to read and review, and a reusable admin-caller e2e setup for future admin endpoint specs.

# Plan: Split auth.controller.account.e2e-spec.ts (401 lines) and extract test support

Issue: [670-split-auth-controller-account-e2e-spec-ts-401-lines-and-extract-test-support.md](../../issues/670-split-auth-controller-account-e2e-spec-ts-401-lines-and-extract-test-support.md)

## Overview

Split the 401-line `auth.controller.account.e2e-spec.ts` into four e2e specs of 300 lines or less, and move the shared `PATCH /auth/account.json` request builder and lockout loop into a new `support/account-requests.ts`. Only test code changes.

See [backend.md](backend.md) for the full plan.

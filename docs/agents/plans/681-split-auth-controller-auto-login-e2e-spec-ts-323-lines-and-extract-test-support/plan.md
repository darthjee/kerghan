# Plan: Split auth.controller.auto-login.e2e-spec.ts (323 lines) and extract test support

Issue: [681-split-auth-controller-auto-login-e2e-spec-ts-323-lines-and-extract-test-support.md](../../issues/681-split-auth-controller-auto-login-e2e-spec-ts-323-lines-and-extract-test-support.md)

## Overview

Split the 323-line automatic-login e2e spec into three specs grouped by scenario. Move its local helpers into `auth/tests/support/auto-login-e2e.ts`, and reuse the shared `expectSessionCookiesCleared`. Only test code changes.

See [backend.md](backend.md) for the full plan.

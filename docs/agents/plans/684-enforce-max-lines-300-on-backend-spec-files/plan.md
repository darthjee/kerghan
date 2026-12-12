# Plan: Enforce max-lines 300 on backend spec files

Issue: [684-enforce-max-lines-300-on-backend-spec-files.md](../../issues/684-enforce-max-lines-300-on-backend-spec-files.md)

## Overview

Remove the `'max-lines': 'off'` override for spec files from `backend/eslint.config.mjs`, so backend specs fall under the same `max-lines: ['warn', { max: 300 }]` rule as backend source. Then document the limit. The only agent with work is `backend`.

See [backend.md](backend.md) for the full plan.

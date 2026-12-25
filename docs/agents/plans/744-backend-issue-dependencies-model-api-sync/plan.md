# Plan: Backend: issue dependencies (model, API, sync)

Issue: [744-backend-issue-dependencies-model-api-sync.md](../issues/744-backend-issue-dependencies-model-api-sync.md)

## Overview

Adds the `issues_dependencies` table, the four new routes, and the GitHub sync integration that
let a Kerghan issue declare it is blocked by another Kerghan issue, kept synced with GitHub for
issues linked on both sides.

Spec: [Issue dependencies ("blocked by")](docs/agents/specs/issue-dependencies/specs.md)

Spec revision: `sha256:cc1640f521c4dade3bf518ef0a6d3633126c3d045c66ca4ce403d080660d4de9`

The spec wins on technical detail; the issue on scope.

See [backend.md](backend.md) for the full plan.

# Plan: Backend: issue dependencies (model, API, sync)

Issue: [744-backend-issue-dependencies-model-api-sync.md](../issues/744-backend-issue-dependencies-model-api-sync.md)

## Overview

Adds the `issues_dependencies` table, the four new routes, and the GitHub sync integration that
let a Kerghan issue declare it is blocked by another Kerghan issue, kept synced with GitHub for
issues linked on both sides.

Spec: [Issue dependencies ("blocked by")](../specs/issue-dependencies/specs.md)

See [backend.md](backend.md) for the full plan.

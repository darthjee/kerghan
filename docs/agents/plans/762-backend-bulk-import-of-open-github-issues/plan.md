# Plan: Backend: bulk import of open GitHub issues

Issue: [762-backend-bulk-import-of-open-github-issues.md](../../issues/762-backend-bulk-import-of-open-github-issues.md)

## Overview
Backend bulk import of a repository's open GitHub issues: a listing operation, two state tables, the `issues.import` worker job, two routes, the project refresh change and the skip record written on unlink.

Spec: [Next workable issue](docs/agents/specs/next-workable-issue/specs.md)
Spec revision: `sha256:afb4d8df3e8d30575a221522e88bd7d38b104e5c01398d96a70a298277b9ab9c`
The spec wins on technical detail; the issue on scope.

See [backend.md](backend.md) for the full plan.

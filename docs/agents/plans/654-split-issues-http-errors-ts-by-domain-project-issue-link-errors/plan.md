# Plan: Split issues-http-errors.ts by domain (project / issue / link errors)

Issue: [654-split-issues-http-errors-ts-by-domain-project-issue-link-errors.md](../../issues/654-split-issues-http-errors-ts-by-domain-project-issue-link-errors.md)

## Overview
Split `backend/src/issues/issues-http-errors.ts`, which sits at the 300-line limit, into three files by domain: `project-http-errors.ts`, `issue-http-errors.ts` and `issue-link-http-errors.ts`. Move each error verbatim, point every importer at its new file, split the unit spec to match, delete the old file and update the two docs that name it. There is no behavior change.

See [backend.md](backend.md) for the full plan.

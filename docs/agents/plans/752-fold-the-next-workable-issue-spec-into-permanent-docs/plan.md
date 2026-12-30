# Plan: Fold the next-workable-issue spec into permanent docs

Issue: [752-fold-the-next-workable-issue-spec-into-permanent-docs.md](../../issues/752-fold-the-next-workable-issue-spec-into-permanent-docs.md)

## Overview
Move the durable content of the #746 spec into `docs/agents` following its Fold map, repoint the
code comments that name the spec, and remove the spec. Documentation and comments only.

Spec: [Next workable issue](docs/agents/specs/next-workable-issue/specs.md)
Spec revision: `sha256:ab4c9d272d66f41f1acdf2bfb940e9f95160ad22b43d11c64be683ff17f34108`
The spec wins on technical detail; the issue on scope.

## Agents involved

- [architect](architect.md)
- [backend](backend.md)

## Shared contracts

- The spec is removed last, by the architect. The backend repoints every comment that names
  `docs/agents/specs/next-workable-issue/` to the Fold map destination of the same section.
- Destinations (all under `docs/agents/`): `modules/issues/{data-model,sync,github-link,security}.md`,
  `backend/routes/issues/{issues,sub-issues,next-issue,github-link,errors-and-validation}.md`,
  `modules/integrations/github-service/issues.md`. Where the architect moves content to a new page to
  respect file size, the parent page keeps a link with the same heading.

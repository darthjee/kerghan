# Fold the next-workable-issue spec into permanent docs

**Spec hub:** [docs/agents/specs/next-workable-issue/specs.md](docs/agents/specs/next-workable-issue/specs.md)

## Context

The work of #746 is implemented, so its spec content belongs in the permanent docs (the Issues and Projects module, its routes and the product definitions). This is the fold issue for the spec of #746: it moves the spec's durable content into `docs/agents` and removes the spec. The spec hub is the path in this issue's `**Spec hub:**` pointer.

## What needs to be done

Follow the fold step order of the spec pipeline:

1. Run the `spec_fold_check` preflight (#946) before editing anything. Do not proceed while it refuses.
2. Write each destination named in the hub's `## Fold map`, with its provenance footer ``> Folded from spec `<hub path>` by #752.``. Fold the final state, in present tense, never pasted verbatim. Create a map destination that does not exist yet.
3. Remove the spec files (or the topic directory) and the hub's row from `docs/agents/specs.md`, last.

Also update two pages that the Fold map does not list and that still describe only the old GitHub write operations (fold note from #760 / PR #765):

- `docs/agents/architecture/security.md` ("Fixed operations" and token permissions)
- `docs/agents/modules/integrations/github-service/api.md`

Never rewrite historical issues. A re-run with the same map changes nothing and never duplicates folded content or a footer.

## Acceptance criteria

- [ ] `spec_fold_check` passes before the edits, and `spec_fold_check --verify` passes on the PR.
- [ ] Every destination in the `## Fold map` carries its provenance footer.
- [ ] No spec file and no `docs/agents/specs.md` row for the hub remain.
- [ ] The two pages named in the fold note describe the current GitHub write operations.

## Dependencies

Blocked by the implementation issues of the #746 split.

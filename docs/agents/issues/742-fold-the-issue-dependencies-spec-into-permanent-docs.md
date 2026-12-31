**Spec hub:** [docs/agents/specs/issue-dependencies/specs.md](docs/agents/specs/issue-dependencies/specs.md)

## Context

This is the fold issue for the spec of #739. It moves the spec's durable content into
`docs/agents` and removes the spec. The spec hub is the path in this issue's `**Spec hub:**`
pointer.

## What to do

Follow the fold step order (`docs/agents/specs.md#lifecycle`, `docs/agents/specs.md#status`):

1. Run the `spec_fold_check` preflight before editing anything. Do not proceed while it refuses.
2. Write each destination named in the hub's `## Fold map`, with its provenance footer
   `> Folded from spec \`<hub path>\` by #<this issue>.`. Fold the final state, in present tense,
   never pasted verbatim. Create a map destination that does not exist yet.
3. Remove the spec files (or the topic directory) and the hub's row from `docs/agents/specs.md`,
   last.

Never rewrite historical issues. A re-run with the same map changes nothing and never duplicates
folded content or a footer.

## Acceptance criteria

- `spec_fold_check` passes before the edits, and `spec_fold_check --verify` passes on the PR.
- Every destination in the `## Fold map` carries its provenance footer.
- No spec file and no `docs/agents/specs.md` row for the hub remain.

## Dependencies

Blocked by every implementation sub-issue the implementation-split issue creates — the fold can
only run once they are all done. (That dependency is created automatically once those sub-issues
exist, per the hub's `**Folded by:**` field.)

## Scope

In scope:

- Fold the four parts (`model.md`, `sync.md`, `api.md`, `frontend.md`) into the destinations of the hub's `## Fold map`. Parts of this content already exist in the permanent docs: merge with it instead of duplicating it.
- Replace every link to `specs/issue-dependencies/` in the permanent docs (currently in `modules/issues/data-model.md`, `modules/issues/sync.md`, `modules/issues/security.md` and `backend/routes/issues/dependencies.md`) with the folded text or a link to it.
- Repoint the `specs/issue-dependencies/` references in `backend/` comments to the permanent docs, comments only.
- Remove the spec's row from "Active specs" in `docs/agents/specs.md`, leaving "None." if no other spec is active by then, and record the dependencies in the existing "Issues and Projects" row of "Completed specs".

Out of scope: any change in behavior, code or tests (beyond comment paths), and closing or editing #739.

## Edge cases

- A spec statement that differs from what was built: the permanent doc describes the built behavior (the final state).
- The GitHub App permission for the dependency writes is documented in `sync.md` as a working assumption (`issues: write`) to be confirmed by the opt-in live contract spec: fold it as such unless the repository shows it was confirmed.
- The spec's "Required tests" sections are durable content too: they go to the destination of their part, or to the module's testing pages linked from it.

## Verification

- `spec_fold_check` before the edits and `spec_fold_check --verify` on the PR.
- No reference to `specs/issue-dependencies` remains outside historical issue files, and the relative links in the edited docs resolve.
- Backend lint passes for the comment edits, run through `docker-compose`.

## Compatibility, security and performance

Documentation and comment changes only: no effect on behavior, data, integrations, attack surface or performance. The security rules in the spec (credential boundary, no enforcement, exposed identifiers) must survive the fold.

## Autonomous decisions

- **Scope boundaries:** fold per the Fold map, repoint doc links and backend comments, update the specs index (the previous fold, #752, repointed code comments the same way).
- **Alternative solutions:** not applicable (the issue and `docs/agents/specs.md` fix the fold procedure).
- **Edge cases:** permanent docs follow the built behavior where it differs from the spec (the issue asks to fold the final state).
- **Backward compatibility:** not applicable (documentation and comments only).
- **Testing strategy:** fold check, reference search, link check and backend lint (existing convention).
- **Performance & security considerations:** not applicable (no runtime change); the spec's security rules are kept in the folded text.
- **Completed specs index:** extend the "Issues and Projects" row instead of adding one (assumption: dependencies are part of that module, as the next-workable-issue features are listed there).
- **`product.md` and `product-owner` map:** no change required (assumption: the Fold map names neither, and the map row for Issues and Projects already points at the permanent docs).
- **Required tests placement:** each part's tests go in a "Required tests" section of the page that receives its rules, indexed in `modules/issues/required-tests.md` with where they are covered (existing convention, as folded by #752).
- **Hub destinations:** `backend/routes/issues.md` and `modules/issues/frontend.md` carry the provenance footer too, even when the content itself goes to their pages (`spec_fold_check --verify` expects every map destination to have it).
- **Placement within pages:** routes, dependency object and cross-project search in `backend/routes/issues/dependencies.md`, error codes in `errors-and-validation.md`, the panel in `modules/issues/frontend/screens-and-flows.md` (assumption: these pages already hold the related content).
- **Ownership:** `architect` edits the docs and `backend` the `backend/` comments (existing agent scopes; no new top-level folder).

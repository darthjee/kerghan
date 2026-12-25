**Spec hub:** [docs/agents/specs/next-workable-issue/specs.md](docs/agents/specs/next-workable-issue/specs.md)

## Context

#746 adds an endpoint that returns the next workable issue of a repository, chosen by filters, so that a person or an AI agent can work through a queue. Its decisions: phases are expressed with labels (new on Kerghan issues, synced two-way with GitHub); an epic filter uses a new parent/sub-issue relationship synced with GitHub sub-issues; a user-triggered bulk import brings in a repository's open GitHub issues; an issue is workable when open, matching the label filters, not blocked (#739) and not claimed; ordering is by optional priority labels, then oldest first; an optional claim is a lease (default 1 hour, maximum 24); access uses the existing session login.

Suggested parts: labels, parent/sub-issues, bulk import, next-issue API and claiming, frontend. Each part ends with its own "Required tests" section.

This issue generates the spec for #746. The spec hub is the path in this issue's `**Spec hub:**` pointer.

## What to do

- Create the hub and its parts at the path in this issue's pointer. Split the spec into the parts the discussion agreed on, and list them under `## Parts` in the hub.
- Start the hub's `## Fold map`: map every part or section to a destination under `docs/agents`, or to `drop`. Later issues refine it.
- Set the hub `Status` to `Drafting`.
- Set the hub's `**Folded by:**` to "the sub-issue of #746 that carries the fold type label". Never write a literal issue number there: the fold issue's number is not known when this issue is drafted.
- Add the row for the hub to `docs/agents/specs.md`.

## Acceptance criteria

- The hub exists at the pointer path and every part it lists exists.
- The hub has `Status: Drafting`, a `## Fold map` and a `**Folded by:**` line that names the fold sub-issue by its label.
- `docs/agents/specs.md` has the row for the hub.

## Dependencies

None. This is the first sub-issue of the split.

## Scope boundaries

- In scope: documentation only, namely the hub, its parts and its row in `docs/agents/specs.md`.
- Out of scope: code, migrations, permanent docs, and the refinements left to the three enhancement issues (labels; parent/sub-issues; bulk import, next-issue selection and claiming).

## Spec parts

One file per concern, each ending in a "Required tests" section. Data model, API and security rules live in the part they belong to.

| File | Content at generation | Refined by |
| --- | --- | --- |
| `labels.md` | Label storage, per-label three-way merge with GitHub, editing API, limits, errors | labels enhancement |
| `sub-issues.md` | Parent/sub-issue relationship and its GitHub sync | parent/sub-issues enhancement |
| `import.md` | Bulk import and how project refresh picks up new issues | selection and claiming enhancement |
| `next-issue.md` | Route, filters, ordering, claim and release, empty response | selection and claiming enhancement |
| `frontend.md` | Label and parent editing, bulk import action, claim visibility | any enhancement that changes the UI |

## Depth of the generated spec

- Carry every decision of #746 into the matching part.
- Where a technical detail can be settled from the existing module docs, settle it, following their conventions.
- Where it cannot (for instance GitHub API behaviour or permissions for labels and sub-issues), list it under an "Open questions" heading in that part for the matching enhancement issue. Do not present an assumption as a decision.

## Existing decisions the spec must revisit

The spec states each of these explicitly, since the current module docs say otherwise:

- Labels are listed as not built, and the GitHub write body allowlist is only `title`, `body` and `state`.
- Bulk import is out of scope in v1, and import is one issue at a time.
- The GitHub-link rules assume one link is created at a time (no project-level "unlink all").
- The dependencies feature (#739) only records blockers and enforces nothing; the next-issue route reads them to skip blocked issues, without changing that rule for any other action.

## Fold map destinations

- `labels.md`, `sub-issues.md`, `import.md`, `next-issue.md`: the Issues and Projects module docs under `docs/agents/modules/issues` and its routes under `docs/agents/backend/routes/issues`, mapped by section.
- `frontend.md`: `docs/agents/modules/issues/frontend.md` and its pages.
- Hub goal and scope: `drop`, except the product decision, which goes to `docs/agents/product.md`.

## Edge cases

- #739 may still be in implementation: the spec references its spec hub, or the permanent docs if it has been folded, whichever exists when this is written.
- `docs/agents/specs.md` currently lists "Issue dependencies" as active: add a second row and leave that one untouched.

## Backward compatibility

Documentation only; nothing existing changes behaviour.

## Testing strategy

Check that every listed part exists, that the Fold map covers every part and hub section, and that relative links resolve.

## Performance and security

No runtime impact. The parts must state the access scoping, credential boundary, rate limits and logging rules for every new route and GitHub call.

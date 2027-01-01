**Spec hub:** [docs/agents/specs/issue-queues/specs.md](docs/agents/specs/issue-queues/specs.md)

## Context

Issue #806 defines the product decisions and scope for private, ordered issue queues across a user's projects. This issue creates the shared technical spec before any implementation issues are created. The spec hub is the path in this issue's `**Spec hub:**` pointer.

## What to do

- Create the spec hub and concern-based parts under the path in this issue's pointer. Cover the data model, queue and membership APIs, queue-based next-issue selection, frontend behavior, ownership/security, ordering and concurrency, limits, deletion/edge cases, compatibility, and required tests. Treat #806 as the source for already-made product decisions; record any technical detail needed for implementation without reopening those decisions unnecessarily.
- Start a complete `## Fold map` that maps every hub section and part to permanent `docs/agents/` destinations or `drop`, and use the `docs/agents/specs.md` conventions.
- Set the hub's `Status` to `Drafting`; because this split has no enhancement issues, set it to `Ready` in this same PR once the complete spec and fold map are validated.
- Set the hub's `Origin` to `#806` and its `Folded by` field to the bare `#N` of the fold issue.
- Add the hub to the Active specs table in `docs/agents/specs.md` with status `Ready`.

## Acceptance criteria

- The hub and all listed parts exist at the pointer path, and the spec is detailed enough to derive implementation issues without reopening the product decisions in #806.
- The hub includes the required pipeline fields, a complete fold map, and status `Ready` once this issue's PR is complete.
- `docs/agents/specs.md` lists the active hub with status `Ready`.
- Required tests are specified next to the behavior they verify.

## Dependencies

- None. This is the first issue in the spec pipeline.

## Enhancement decisions

The product choices in #806 are settled and authoritative; this issue needs no enhancement sub-issues and must not reopen them. For the technical details, use these defaults:

- Keep queues and queue-entry behavior inside the Issues module, with separate queue and membership records, application-generated public UUIDs, and logical (not physical) references consistent with that module's data model. Membership is unique per queue/issue and per queue/position; positions are dense and queue-local.
- Reuse the Issues module's ownership checks, authenticated/origin-checked/no-store route rules, injected-clock timestamps, cleanup conventions, and lock order. Serialize membership edits per queue; cap checks and all-or-nothing reorder must be transactional. Queue-based claims must lock and recheck the selected issue using the same issue-level guarantee as repository selection.
- Keep the limits from #806 fixed (100 queues per user; 5,000 memberships per queue) and expose limit conflicts as documented `409` errors. Queue mutations use the existing per-user issue-edit rate-limit convention; do not add environment variables solely for queue limits or rate limiting.
- Specify pagination and route shapes in the spec, preserving stable queue order and the existing API/error conventions. Do not expose internal database ids or distinguish another user's queue from a missing queue.
- Issue #818 is the fold issue: the hub must use `- **Folded by:** #818`. The final PR must contain a complete fold map and leave both the hub and active-spec index at `Ready` (the temporary `Drafting` state is not a delivered state).

These choices resolve the enhancement checklist: scope and alternatives are settled by #806; edge cases and compatibility follow its decisions and the existing Issues contracts; tests must cover the listed behavior including concurrency, ownership/non-disclosure, deletion cleanup, limits, and unchanged repository-only selection; performance and security follow the bounded queue size and existing Issues protections. No question or `Question` label is needed.

## Autonomous decisions

- **Scope boundaries:** documentation only (the spec hub, its parts and the Active specs row); no code, migrations or configuration, and the product choices of #806 stay fixed (stated in this body).
- **Alternative solutions:** those weighed in #806 are settled and are not reopened.
- **Edge cases:** the spec covers those listed in #806 and also states how queue selection fits the existing next-issue rules, namely the `epic` descendant filter when no `repository` is given, and the claim lock order, since the current claim transaction locks the project row first and a queue may span projects.
- **Backward compatibility:** additive, as #806 states; requests to `POST /issues/next.json` without `queue` are unchanged.
- **Testing strategy:** this PR is checked by reviewing the hub fields, part links, fold map coverage and index row; the "Required tests" sections describe the tests of the later implementation issues.
- **Performance & security considerations:** the spec carries the bounds and protections of #806 and "Enhancement decisions"; this PR adds no runtime surface.
- **Missing spec hub:** the hub and its parts do not exist before this issue runs and are its deliverable, so their absence does not block refinement or planning (stated in the answered question below).
- **Spec layout:** the hub is `specs.md` in `docs/agents/specs/issue-queues/`, with parts split by concern for data model (ordering, concurrency, cleanup and limits), API routes, next-issue selection and claims, security and ownership, and frontend, each ending in "Required tests"; edge cases and compatibility sit in the part that owns the behavior (the pipeline conventions in `docs/agents/specs.md`).
- **Fold destinations:** the fold map targets the existing Issues permanent docs (`docs/agents/modules/issues.md` and its pages, `docs/agents/backend/routes/issues.md` and its pages) and `docs/agents/product.md`, adding new queue pages under those folders where a part would not fit an existing page (existing convention, since queues live in the Issues module).
- **Permanent docs in this PR:** apart from the Active specs row, they are left unchanged, including the "saved queues" exclusion in `docs/agents/product.md`, which the fold updates (#806 assigns that to the closing stage).
- **Owning agent:** `architect` writes the spec, as it is all under `docs/agents/`; no new top-level folder is introduced.

### Answered: enhance

> The declared spec is not ready. REASON=missing; declared path: **Spec hub:** [docs/agents/specs/issue-queues/specs.md](docs/agents/specs/issue-queues/specs.md); MESSAGE: the issue declares a spec at `docs/agents/specs/issue-queues/specs.md` and it does not exist; spec generation has not run yet. This issue carries the Spec Generation label and is meant to write that spec: should it skip enhancement and go straight to spec generation?

> Create the hub file as part of this issue


## Follow-ups

- #818 mentions an "Issues-and-Queues" row in `.claude/agents/product-owner.md`, but the map only has an "Issues and Projects (#483)" row; the fold should update that row or add one for issue queues.

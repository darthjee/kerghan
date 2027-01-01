**Spec hub:** [docs/agents/specs/epic-issue-activity-graph/specs.md](docs/agents/specs/epic-issue-activity-graph/specs.md)

## Context

Issue #808 is the product decision and scope authority for this opt-in issue activity graph. Create the feature spec from those decisions; do not reopen settled choices or expand scope. This issue generates the spec for #808. The spec hub is the path in this issue's `**Spec hub:**` pointer.

## Problem

Fetched GitHub issue data is read live in the browser and is not persisted by default, so there is no stored history to graph. #808 settles the product decisions for the opt-in activity graph, but no spec yet defines the contracts that implementation issues can build against.

## Benefits

Implementation issues split from the spec share one agreed definition of the data, jobs, API and screen, without reopening settled choices.

## Spec structure and decisions to carry forward

Create a pipeline spec at the pointer path, split into these four concern parts (the hub links them under `## Parts`):

1. **Data model and privacy** — per-user/per-added-repository ownership; explicit per-repository consent before any activity is collected; only the repository ID, issue number/ID, `created_at`, current nullable `closed_at`, `updated_at`, and per-repository sync state/progress are persisted. Never store issue content such as title, body, labels, or comments.
2. **GitHub collection and job lifecycle** — backend calls through the owner's usable integration; user-started, resumable history backfill and user-triggered incremental refresh only; all available issues including open and closed, excluding pull requests; pagination, idempotency, checkpoints, rate limits, retries, progress, failure, and retention of the last successfully observed record when an issue is unavailable.
3. **Stats API and aggregation** — inclusive date range, one or more user-added repositories, day/month grouping in a requested IANA time zone, browser-zone default, inverted-range rejection, a 10-year maximum, UTC storage and local-calendar bucketing. Count opened issues by creation date and closed issues only by their latest current `closed_at`; a reopened issue is not counted as closed. This is a current-state metric, not a close/reopen event history.
4. **Frontend experience** — graph and filters, explicit history-start consent, manual refresh, visible coverage start and sync state/progress, including queued/running/complete/failed and partial or unavailable history.

Use the choices above and #808 as normative. Where #808 specifies a behavior more precisely, carry that exact behavior into the relevant part. The spec must define the contracts and tests, not implementation details or additional product scope.

## What to do

- Create the hub and all four parts at the path in this issue's pointer. Follow the pipeline-spec conventions in `docs/agents/specs.md`: include the exact hub fields `- **Status:** Drafting`, `- **Origin:** #808`, and `- **Folded by:** #824`; include `## Parts` and a complete `## Fold map`.
- Start the Fold map with a destination for every part and every foldable hub section. Use permanent `docs/agents/` destinations or `drop` with a reason; the fold issue may refine this map later.
- Name the parts `data-model-and-privacy.md`, `collection-and-jobs.md`, `stats-api.md` and `frontend.md`, in the hub's folder. The hub (`specs.md`) carries the overview, purpose, scope, the #808 product decision and the `## Parts` index.
- In the hub, name the existing statements the spec overrides and the fold must rewrite: the "Deferred" entries of `docs/agents/product.md` on opt-in issue persistence, historical/trend collection and using integration credentials for fetched issues, and the matching statements in `docs/agents/flow.md`. Each stays deferred for anything #808 does not cover.
- Add the hub's row to the Active specs table in `docs/agents/specs.md`.
- Keep the hub `Drafting` while enhancement work is open. No enhancement issue is currently planned, so set it to `Ready` once all parts, tests, and the Fold map are complete and no enhancement issue remains.
- Put a `Required tests` section at the end of each part, next to the rules it verifies. Include tests for repository ownership and cross-user denial; consent/no collection before opt-in and minimal persistence; pagination, idempotency, retries/rate limits, checkpoints and partial/failed history; exclusion of pull requests and current-state close counting; date-range validation, local calendar boundaries, IANA time zones and DST; and empty, unavailable, and private-repository cases.

## Acceptance criteria

- The hub exists at the pointer path and every part it lists exists.
- The hub has the required `Status`, `Origin`, and `Folded by` fields; `Origin` is `#808`, and `Folded by` is the bare `#824`.
- Every part and foldable hub section is covered by the Fold map, and every part has its required tests.
- `docs/agents/specs.md` lists the hub as active with the matching status.
- The spec resolves all decisions in #808 without expanding scope and includes required tests for its rules.
- The status is `Drafting` while enhancement work is open and `Ready` when the spec is complete with no open enhancement issue.

## Dependencies

None; this is the first issue in the spec lifecycle.
## Enhancement decisions

The decisions in #808 are settled and normative; this issue must not reopen or broaden them. The chosen approach is opt-in, repository-scoped backend collection through the owner's usable integration, persisting only the minimum activity fields, with explicit user-started history sync and user-triggered refresh. This is preferred over live browser-only fetching because the graph needs durable history and private-repository support; scheduled polling/webhooks and storing issue content are intentionally excluded to preserve user control and data minimization.

- Keep the spec-generation work documentation-only: do not implement entities, routes, jobs, UI, or migrations here.
- Preserve existing live issue fetching and all existing repository/integration behavior; the opt-in history feature is an additive exception, not a change to default issue persistence.
- Treat #808 as the source for settled product behavior. Specify the contracts needed to implement it (including ownership/consent, time-zone and range semantics, progress/failure states, and unavailable issue handling) without prescribing code structure.
- The required tests in each part are test scenarios/contracts for later implementation, not a demand to implement tests in this issue. Cover the listed success, boundary, access-control, and failure cases; don't leave incomplete history appearing complete.
- If authoring uncovers a genuinely unresolved product or cross-part contract choice that cannot be resolved from #808 or existing project conventions, stop short of guessing: add a focused question comment, apply the `Question` label, and create/resume an enhancement issue before marking the spec `Ready`. Do not ask about choices already settled above.

## Autonomous decisions

- **Scope boundaries:** documentation only: the hub, its four parts and the row in `docs/agents/specs.md`; in and out of scope for the feature are those of #808.
- **Alternative solutions:** opt-in backend collection, as settled in #808; live browser-only fetching, scheduled polling and webhooks are not used.
- **Edge cases:** the parts cover those listed above and in #808. A repository with no usable integration cannot sync history and the screen says so. Deleting a user removes their activity records and sync state, following the `user.deleted` convention in `docs/agents/modules/repositories/data-model.md`. Removing an added repository does not exist today and is not added here.
- **Backward compatibility:** the feature is additive; live issue fetching and repository and integration behavior are unchanged.
- **Testing strategy:** each part ends with its `Required tests`; this issue adds no code or tests, and is checked against the acceptance criteria.
- **Performance and security:** as settled in #808: ownership-scoped access, server-side GitHub calls through Integrations, minimal stored fields, the 10-year query cap and rate-limit-aware resumable sync.
- **Job mechanism:** history backfill is specified as a resumable `deku-swarm` job, as #808 states and the backend already uses.
- **Active specs index:** `## Active specs` currently reads `None.`, so the issue replaces that with a table holding this hub's row and its status.
- **Spec not yet existing:** not a blocker; creating it is this issue's own work (owner's answer below).
- **Spec location:** the `**Spec hub:**` pointer (`docs/agents/specs/epic-issue-activity-graph/specs.md`) is used, not the `docs/agents/specs/issue-activity/` path in #808's implementation sequence, and not a `README.md` hub (this issue and #808's split both name the pointer path).
- **Part file names:** `data-model-and-privacy.md`, `collection-and-jobs.md`, `stats-api.md`, `frontend.md` (assumption: named after the four concerns, easy to rename).
- **Overridden product docs:** the hub names the `product.md` "Deferred" entries and `flow.md` statements it overrides, so the active spec is not a doc conflict (convention in `.claude/agents/product-owner.md`).
- **Product-owner map:** not changed by this issue (`docs/agents/specs.md` assigns that update to the fold, and the Active specs list is authoritative meanwhile).

### Answered: enhance

> Spec not ready (REASON=missing) at docs/agents/specs/epic-issue-activity-graph/specs.md: the issue declares a spec at `docs/agents/specs/epic-issue-activity-graph/specs.md` and it does not exist; spec generation has not run yet. Since #822 is the Spec Generation issue that creates this spec, should enhancement proceed without it?

> Create the file as part of this issue

## Follow-ups

- The root `CLAUDE.md` boundary on GitHub credential use names linked issues as the only backend issue read/write. Activity sync adds another backend issue read, and a Fold map can only target `docs/agents/`, so the implementation work needs to update that boundary.

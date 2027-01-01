# Spec: Issue activity graph

- **Status:** Ready
- **Origin:** #808
- **Folded by:** #824

## Overview

A user sees how many GitHub issues were opened and closed per day or per month, on a graph,
filtered by period and by the repositories they added. The graph is drawn from data that Kerghan
collects and stores, only for repositories whose history the user explicitly started, so it can
include private repositories and stays available across visits.

## Purpose

This is the shared definition the implementation issues of #808 build against. It defines
contracts and required tests, not code. The feature is built as a new **Activity** module
(backend) and page (frontend), following the conventions of
[Repositories](../../modules/repositories.md), [Issues and Projects](../../modules/issues.md),
[Workers](../../modules/workers.md) and
[Integrations](../../modules/integrations/github-service.md).

## Scope

In scope:

- persisted, opt-in issue activity for the user's added repositories;
- a user-started, resumable history backfill with progress and retry;
- a user-triggered incremental refresh;
- a stats API and a graph with date, repository and granularity filters.

Out of scope:

- counting every close and reopen event;
- other metrics (time to close, labels and so on), and exporting data;
- scheduled sync, webhooks and background polling;
- live issue fetching for the graph, and storing any issue content;
- collecting data before the user opts in;
- stopping a repository's history or deleting its collected data on demand (not decided by #808,
  so it needs its own product decision);
- removing an added repository, which does not exist today.

Existing live issue fetching, repository behavior and integration behavior do not change. The
feature is additive.

## Product decision

#808 is the product decision. Its rules:

| Topic | Decision |
|---|---|
| Metrics | GitHub issues opened and closed. Pull requests are excluded. |
| Grouping | Calendar day or calendar month in the chosen IANA time zone. The browser's zone is the default, changeable on the graph. No account-level time-zone preference. |
| Filters | Inclusive start and end date, and one or more added repositories. An inverted range is rejected. A request covers at most 10 years. |
| Opt-in | Nothing is collected until the user starts a repository's history sync. Starting it is the consent to persist the activity fields. Each repository shows its coverage start date and sync status. |
| Refresh | User-triggered and incremental. No schedule, webhook or polling. |
| Storage | Only the GitHub repository id, issue number and id, `created_at`, current `closed_at` (nullable) and `updated_at`, plus per-repository sync state and progress. Timestamps in UTC. |
| GitHub access | The backend calls GitHub with the owner's usable integration, inside the Integrations module. Only the owner's added repositories are eligible. |
| Backfill | A resumable `deku-swarm` job over all issues, open and closed, without pull requests; handles rate limits; idempotent. |
| Reopened issues | An issue counts as closed only while GitHub says it is closed, on its latest `closed_at`. This is a current-state metric. |
| Unavailable data | A deleted or inaccessible issue cannot be inferred: its last observed record is kept, and sync failure and coverage are shown. |

## Statements this spec overrides

While this spec is active it overrides the statements below, only for what #808 covers. The fold
rewrites them. Everything else in them stays deferred or unchanged.

- [product.md](../../product.md), "Deferred":
  - **Opt-in issue persistence**: brought into scope for the activity fields only. Persisting
    fetched issues or any issue content stays deferred.
  - **Historical/trend collection**: brought into scope for opened and closed counts over time,
    collected on user request. Periodic snapshotting and other trends stay deferred.
  - **Using integration credentials for fetched issues**: brought into scope for the activity
    collection only. The dashboard's live issue fetching stays unauthenticated, in the browser.
- [product.md](../../product.md), "What the backend persists", "Issue fetching model" and
  "GitHub access" (the linked issue stops being the only case where the backend reads issues), and
  the "Persistence" entry of "Issues and Projects" (which calls opt-in persistence deferred).
- [flow.md](../../flow.md): the "Overview" and step 1 statements that the backend stores no GitHub
  issue data and that issue fetching does not use integrations, and the three entries of
  "Deliberately deferred" (opt-in issue persistence, historical/trend collection, private repos
  for issue fetching), in the same limited way as above.
- [architecture/security.md](../../architecture/security.md#github-credentials-stay-in-the-backend):
  the list of backend uses of a credential gains the activity collection.

The root `CLAUDE.md` boundary on GitHub credentials names linked issues as the only issue read and
write by the backend. A Fold map can only target `docs/agents/`, so the first implementation issue
that reads issues for activity updates that boundary in the same change.

## Parts

- [Data model and privacy](data-model-and-privacy.md): ownership, consent, stored fields,
  deletion.
- [Collection and jobs](collection-and-jobs.md): GitHub reads, backfill and refresh, checkpoints,
  rate limits, failures.
- [Stats API](stats-api.md): routes, validation, time zones, counting and bucketing.
- [Frontend](frontend.md): graph, filters, consent, refresh, coverage and sync states.

## Fold map

| Part / section | Destination |
| --- | --- |
| hub: Overview, Scope, Product decision | `docs/agents/modules/activity.md` and `docs/agents/product.md` (an "Issue activity" entry) and `docs/agents/flow.md` (a step for the opt-in history) |
| hub: Purpose | `drop` (the spec's own role) |
| hub: Statements this spec overrides | `docs/agents/product.md` and `docs/agents/flow.md` and `docs/agents/architecture/security.md` (apply the rewrites, not the list) |
| `data-model-and-privacy.md` | `docs/agents/modules/activity/data-model.md` |
| `collection-and-jobs.md` | `docs/agents/modules/activity/collection.md` and `docs/agents/modules/workers.md` (the registered job) and `docs/agents/modules/integrations/github-service/issues.md` (the listing operation) |
| `stats-api.md` | `docs/agents/backend/routes/activity.md` |
| `frontend.md` | `docs/agents/modules/activity/frontend.md` |

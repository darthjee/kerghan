# Spec: Issue queues

- **Status:** Implementing
- **Origin:** #806
- **Folded by:** #818

## Overview

A user defines several private, ordered queues of their Kerghan issues, fills and orders them by
hand, and asks for the next workable issue of a queue. A queue may span projects, including
projects of different repositories and projects without one.

## Purpose

This is the shared definition the implementation issues of #806 build against. It defines
contracts and required tests, not code. Queues are part of the
[Issues and Projects module](../../modules/issues.md) and follow its conventions and its
[routes](../../backend/routes/issues.md): the single access check, public uuids, logical foreign
keys, the injected `Clock`, the lock order and the cleanup contracts.

## Scope

In scope:

- per-user queues: create, list, rename and delete;
- manual membership: add, remove, list and reorder issues;
- next workable issue of a queue, through the existing `POST /issues/next.json`, with claims;
- the screens to manage queues, including adding an issue from its page.

Out of scope:

- automatic rules, saved filters and queue templates;
- sharing and collaboration;
- per-queue claim ownership;
- syncing queues between Kerghan instances, and any change to GitHub sync;
- a screen for `next.json`, which stays an API route.

## Product decision

#806 is the product decision. Its rules:

| Topic | Decision |
|---|---|
| Ownership | A queue belongs to one user, holds only that user's issues of live projects, and is private. |
| Membership | Manual. An issue may be in any number of the user's queues, once per queue. |
| Order | Each membership has a position. Adding appends; removing keeps the relative order of the others; reordering writes a dense sequence. |
| Next issue | `next.json` takes an optional `queue`. The queue order is the selection order, and `priorityLabels` is rejected. `repository` is optional with a queue and narrows it. |
| Workable | Closed, blocked and claimed issues are skipped and keep their place. |
| Claims | Claims stay on issues, so a claim excludes an issue from every queue and repository request. |
| Deletion | Deleting an issue or project removes its entries. Deleting a queue or an entry never changes an issue. |
| Limits | 100 queues per user and 5,000 entries per queue, fixed, refused with `409`. |

## Statements this spec overrides

While this spec is active it overrides the statements below, only for what #806 covers. The fold
rewrites them.

- [product.md](../../product.md#issues-and-projects), "Not included": saved queues are now
  included, as manual queues.
- [modules/issues.md](../../modules/issues.md#scope), "Out of scope": the same.
- [routes/issues/next-issue.md](../../backend/routes/issues/next-issue.md): `repository` is
  required only without `queue`.

## Parts

- [Data model](data-model.md): tables, positions, limits, concurrency, lock order, cleanup.
- [API](api.md): queue and entry routes, validation, errors, rate limit.
- [Next issue by queue](next-issue.md): the `queue` field, filters, ordering, claims.
- [Security](security.md): ownership, non-disclosure, cache, logging, review checks.
- [Frontend](frontend.md): screens, flows and states.

## Fold map

| Part / section | Destination |
| --- | --- |
| hub: Overview, Scope, Product decision | `docs/agents/modules/issues/queues.md` (new) and `docs/agents/modules/issues.md` (scope, glossary, index) and `docs/agents/product.md` (the "Issues and Projects" entry) |
| hub: Purpose | `drop` (the spec's own role) |
| hub: Statements this spec overrides | `docs/agents/product.md` and `docs/agents/modules/issues.md` and `docs/agents/backend/routes/issues/next-issue.md` (apply the rewrites, not the list) |
| `data-model.md` | `docs/agents/modules/issues/queues.md` (tables, positions, concurrency) and `docs/agents/modules/issues/data-model.md` (table list, indexes, lock order, cleanup) |
| `api.md` | `docs/agents/backend/routes/issues/queues.md` (new) and `docs/agents/backend/routes/issues.md` (route list and pages) and `docs/agents/backend/routes/issues/errors-and-validation.md` (codes and validation) |
| `next-issue.md` | `docs/agents/backend/routes/issues/next-issue.md` |
| `security.md` | `docs/agents/modules/issues/security.md` |
| `frontend.md` | `docs/agents/modules/issues/frontend/queues.md` (new) and `docs/agents/modules/issues/frontend.md` (pages list) |

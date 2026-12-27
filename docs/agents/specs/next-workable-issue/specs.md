# Spec: Next workable issue

- **Status:** Ready
- **Origin:** #746
- **Folded by:** #752

## Goal

Given one of the caller's repositories and a set of filters, return the next issue that is
workable, so that a person or an AI agent can work on it, finish, and ask for the next one. Part of
the [Issues and Projects module](../../modules/issues.md).

## Scope

- **In scope:** labels on Kerghan issues, a parent/sub-issue relationship, a bulk import of a
  repository's open GitHub issues, the next-issue route, claim, renewal and release, and editing
  labels and parent in the UI.
- **Out of scope:** a stored priority ranking, saved queues, workflow enforcement, periodic sync and
  webhooks, API tokens (a separate follow-up), cross-user sharing.

The work depends on [Issue dependencies (#739)](../issue-dependencies/specs.md), which records the
blockers this feature reads. It must be implemented first.

## Product decision

- **Phases are labels.** Kerghan issues gain labels, on linked and unlinked issues, synced two-way
  with GitHub for linked ones. Only label names are stored. Moving an issue between phases is
  editing its labels; Kerghan enforces no workflow.
- **Epics are parent issues.** A new parent/sub-issue relationship is synced with GitHub's native
  sub-issues, and the `epic` filter restricts the answer to the descendants of one
  issue, at every level.
- **Coverage comes from a bulk import** that the user triggers. It runs as a worker job and does
  not import again an issue the user unlinked. Refreshing a project also picks up new open issues.
- **Workable** means open, matching the label filters, not blocked (at least one open blocking
  issue) and not claimed. The caller chooses what "workable" means through the
  filters.
- **Ordering** follows an optional list of priority labels, then oldest first. No manual ranking is
  stored.
- **Claiming** is an optional lease (default 1 hour, maximum 24 hours), taken atomically,
  renewable with its claim id, ended by release, expiry or closing the issue, local to Kerghan and
  never synced to GitHub.
- **Access** is the existing session login (password or device authorization), scoped to the
  caller's own issues.
- **The next-issue route never calls GitHub.** It answers from what Kerghan has stored.
- **Purely additive:** new tables, new routes and new fields on issue responses.

## Revisited decisions

The current module docs say otherwise in the following places. This spec changes each of them.

| Current rule | Change | Part |
| --- | --- | --- |
| Labels are listed as not built ([module](../../modules/issues.md#not-built), [data model](../../modules/issues/data-model.md#issues-kerghan-issues), [product](../../product.md#issues-and-projects)) | Labels are stored and synced | [Labels](labels.md) |
| The GitHub write body allowlist is only `title`, `body` and `state` ([security](../../modules/issues/security.md#what-the-write-may-send)) | Two label write endpoints are added (from three write endpoints to five), and so are the sub-issue writes `POST .../sub_issues` and `DELETE .../sub_issue` (body `sub_issue_id` only) | [Labels](labels.md), [Sub-issues](sub-issues.md) |
| A link has four `sync_failed` reasons ([sync](../../modules/issues/sync.md#retries-and-sync_failed)) | A fifth, `validation_failed`, for a label write GitHub rejects | [Labels](labels.md) |
| Bulk import is out of scope in v1, and import is one issue at a time ([GitHub link](../../modules/issues/github-link.md#creating-a-link)) | A bulk import of open issues is added | [Bulk import](import.md) |
| The GitHub-link rules assume one link is created at a time, so there is no project-level "unlink all" ([GitHub link](../../modules/issues/github-link.md#unlinking)) | The assumption no longer holds; there is still no "unlink all" | [Bulk import](import.md) |
| A link is created inside the request, and `issues.reconcile` is the module's one job ([sync](../../modules/issues/sync.md#job)) | The bulk import runs in a second job, `issues.import`, with its own state | [Bulk import](import.md) |
| Link creation enqueues no job ([sync](../../modules/issues/sync.md#triggers)) | A bulk import enqueues reconciles for new links that have a parent or blockers | [Bulk import](import.md) |
| Unlinking only deletes the link and its marker ([GitHub link](../../modules/issues/github-link.md#unlinking)) | It also records the GitHub issue as skipped by the project's imports | [Bulk import](import.md) |
| Dependencies are analysis only and enforce nothing ([#739 spec](../issue-dependencies/sync.md#scope-analysis-only-no-enforcement)) | The next-issue route reads them to skip blocked issues. The rule is unchanged for every other action | [Next issue](next-issue.md) |

Claim renewal goes beyond #746, which names only claim and release.

## Parts

- [Labels](labels.md)
- [Parent and sub-issues](sub-issues.md)
- [Bulk import](import.md)
- [Next issue and claiming](next-issue.md)
- [Frontend](frontend.md)

## Fold map

| Part / section | Destination |
| --- | --- |
| hub: Goal, Scope | `drop` |
| hub: Product decision | `docs/agents/product.md` |
| hub: Revisited decisions | `drop` (each change is folded with its part) |
| `labels.md`: Storage | `docs/agents/modules/issues/data-model.md` |
| `labels.md`: GitHub sync | `docs/agents/modules/issues/sync.md` and `docs/agents/modules/issues/github-link.md` |
| `labels.md`: Editing API | `docs/agents/backend/routes/issues/issues.md` |
| `labels.md`: Limits and errors | `docs/agents/backend/routes/issues/errors-and-validation.md` |
| `labels.md`: Access, credentials, rate limits and logging | `docs/agents/modules/issues/security.md` and `docs/agents/modules/integrations/github-service/issues.md` (writer operations) |
| `labels.md`: Open questions | `drop` (answered by the enhancement before the spec is ready) |
| `labels.md`: Required tests | `docs/agents/modules/issues/required-tests.md` |
| `sub-issues.md`: Relationship | `docs/agents/modules/issues/data-model.md` |
| `sub-issues.md`: `epic` filter | `docs/agents/backend/routes/issues/next-issue.md` (new page) |
| `sub-issues.md`: GitHub sync | `docs/agents/modules/issues/sync.md` and `docs/agents/modules/integrations/github-service/issues.md` (operations) |
| `sub-issues.md`: API | `docs/agents/backend/routes/issues/issues.md` and `docs/agents/backend/routes/issues/errors-and-validation.md` (codes) |
| `sub-issues.md`: Access, credentials, rate limits and logging | `docs/agents/modules/issues/security.md` |
| `sub-issues.md`: Open questions | `drop` (answered by the enhancement before the spec is ready) |
| `sub-issues.md`: Required tests | `docs/agents/modules/issues/required-tests.md` |
| `import.md`: Routes | `docs/agents/backend/routes/issues/github-link.md` and `docs/agents/backend/routes/issues/errors-and-validation.md` (codes) |
| `import.md`: Execution | `docs/agents/modules/issues/sync.md` (job) and `docs/agents/modules/issues/data-model.md` (state table) |
| `import.md`: Listing | `docs/agents/modules/integrations/github-service/issues.md` (listing operation) |
| `import.md`: Import rules, Unlink all | `docs/agents/modules/issues/github-link.md` |
| `import.md`: Relationship data of imported issues, Project refresh | `docs/agents/modules/issues/sync.md` (triggers) |
| `import.md`: Unlinked issues | `docs/agents/modules/issues/data-model.md` (skip table) and `docs/agents/modules/issues/github-link.md` (unlinking) |
| `import.md`: Access, credentials, rate limits and logging | `docs/agents/modules/issues/security.md` and `docs/agents/modules/integrations/github-service/issues.md` (listing operation) |
| `import.md`: Open questions | `drop` (answered by the enhancement before the spec is ready) |
| `import.md`: Required tests | `docs/agents/modules/issues/required-tests.md` |
| `next-issue.md`: Route, Filters and workable rule, Ordering, Response | `docs/agents/backend/routes/issues/next-issue.md` (new page) and `docs/agents/backend/routes/issues.md` (route list) |
| `next-issue.md`: Claims | `docs/agents/modules/issues/data-model.md` and `docs/agents/backend/routes/issues/next-issue.md` |
| `next-issue.md`: Access, credentials, rate limits and logging | `docs/agents/modules/issues/security.md` and `docs/agents/environment-variables/backend.md` (rate-limit variables) |
| `next-issue.md`: Open questions | `drop` (answered by the enhancement before the spec is ready) |
| `next-issue.md`: Required tests | `docs/agents/modules/issues/required-tests.md` |
| `frontend.md` | `docs/agents/modules/issues/frontend.md` and `docs/agents/modules/issues/frontend/screens-and-flows.md` and `docs/agents/modules/issues/frontend/linking-and-sync.md` and `docs/agents/modules/issues/frontend/states.md` |

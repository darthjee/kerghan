# Next workable issue: Labels

Part of [the hub](specs.md). Kerghan issues gain labels, on linked and unlinked issues. This
revisits two existing decisions: labels are listed as
[not built](../../modules/issues.md#not-built), and the GitHub write body allowlist is only
`title`, `body` and `state`
([security](../../modules/issues/security.md#what-the-write-may-send)).

## Storage

- A new table, `issues_labels`, following the module's
  [conventions](../../modules/issues/data-model.md#overview-and-module-layout): `int`
  auto-increment `id` (never exposed), `issue_id` (logical FK to `issues.id`), `name`
  (`varchar`), `created_at` (`datetime`, from the injected `Clock`).
- Unique index on (`issue_id`, `name`). Index names follow `idx_<table>_<cols>`.
- **Only names are stored.** No color, description, GitHub label id or per-repository label
  catalogue.
- The link's base snapshot gains `base_labels` on `issues_github_links`: the set of names as last
  synced. `NULL` means the empty set.
- **Cascades.** Label rows are deleted with their issue, with their project and on `user.deleted`,
  in the same transaction as those rows. The lock order stays projects, issues, then links and
  markers; label rows are written under the issue lock.
- Unlinking keeps the issue's labels and drops `base_labels` with the link.
- **Release migration.** The migration that adds `base_labels` also sets `etag` to `NULL` on every
  link. Without it a `304` would mean "GitHub equals the base" and an existing link would not pull
  its labels until something else changed on GitHub.

## GitHub sync

Labels join the existing [reconcile](../../modules/issues/sync.md#reconcile). There is no new job,
trigger or marker table.

- **Merge per label** against the base snapshot. For each name in the local set (L), the base (B)
  or GitHub's set (G), the value compared is "present or not":

  | L vs B | G vs B | Outcome |
  |---|---|---|
  | equal | equal | Nothing. |
  | equal | differs | Pull: local and base take G. |
  | differs | equal | Push L. |
  | differs | differs | L equals G (presence has two values): base takes it, no push. |

  A label therefore never conflicts, and the timestamp rule used for title, body and state (E7)
  does not apply to labels.
- A local label edit of a `linked` or `sync_failed` link bumps the existing pending marker in the
  same transaction and enqueues one reconcile after the commit (T1). A `gone` link's edits are
  local only.
- Compare-and-clear applies unchanged: if the marker revision moved during the job, pulled labels
  are skipped with the other pulled fields and the job is enqueued again.
- **Link creation.** Import and attach take GitHub's labels, and the base equals them
  ("GitHub's values win"). On attach, differing label sets count in the confirmation:
  `meta.differences` may then include `"labels"` (names of fields only, never label names).
- **Write allowlist.** The writer's allowlist widens to include label changes, built from the diff
  only and still through `IntegrationsGithubIssueWriter` alone. Anything else is still rejected
  before a call. The exact request shape is open (below).
- A refused or failing label push follows the link-level rules of
  [retries and `sync_failed`](../../modules/issues/sync.md#retries-and-sync_failed).

## Editing API

No new route. The existing issue routes gain one field.

- `create.json` accepts `labels?: string[]` (default empty).
- `edit.json` accepts `labels?: string[]`, which replaces the whole set. An omitted field is
  unchanged; `[]` removes every label; `null` is rejected.
- A set equal to the stored one writes nothing, creates no marker and bumps no revision (E12). A
  change of labels updates the issue's `updated_at`.
- Every response that returns an issue, listing rows included, gains `labels`: an array of names.
  Listing loads labels with one query per page, never one per issue.

## Limits and errors

- Each name is a string, trimmed, not blank, with length counted in code points. Wrong types answer
  `400 VALIDATION_FAILED` before any lookup or write, and messages never echo the value.
- Duplicate names in one request are rejected with `400`, compared case-insensitively.
- The maximum name length and the maximum number of labels per issue are open (below). Values
  pulled from GitHub are stored as GitHub returns them and are not rejected by input rules.
- No new error code.

## Access, credentials, rate limits and logging

- **Access:** the module's single access check (project, then issue). Label rows carry no owner.
- **Credentials:** every GitHub call uses the project owner's integration, inside the Integrations
  module, with the existing [candidate selection](../../modules/issues/sync.md#integration-selection).
  No credential reaches the frontend or any response.
- **Rate limits:** label edits count in the existing `ISSUE_EDIT_RATE_LIMITED` window (weight 1).
  GitHub rate limits follow the existing per-integration pause and waiting set.
- **Logging:** ids, operation, status and result kind only. Never a label name.

## Open questions

For the labels enhancement (#748):

- [ ] Which GitHub operations read and write labels: a full `labels` field on the issue `PATCH`, or
  the per-label add and remove endpoints. The first can overwrite a concurrent GitHub change.
- [ ] The GitHub App permission and token permission set for label writes.
- [ ] What GitHub does with a pushed label that does not exist in the repository, and with a
  credential that may edit issues but not create labels.
- [ ] GitHub's limits on label name length and labels per issue, and therefore Kerghan's limits.
- [ ] How GitHub compares names (case, accents, emoji) against the database collation
  `utf8mb4_0900_ai_ci`, which treats case and accent variants as duplicates.
- [ ] Whether a label renamed or deleted on GitHub changes the issue's ETag, so a conditional `GET`
  notices it.

## Required tests

- Every row of the merge table (unit), including the same change on both sides.
- `NULL` `base_labels` equals the empty set; after the migration an existing link pulls its labels.
- A label edit of a linked issue bumps the marker in the same transaction; an unchanged set writes
  nothing; a `gone` link gets no marker.
- A marker revision change during the job skips pulled labels and re-enqueues `(race)`.
- Import and attach store GitHub's labels; attach with differing sets requires confirmation.
- The writer sends only the allowlisted changes and rejects any other field (unit, contract).
- `edit.json` replace, clear, omit and validation cases; duplicates answer `400`.
- Cascades on issue delete, project delete and `user.deleted` `(db)`.
- Two-user baseline and the route access matrix; the content canary finds no label name in logs.

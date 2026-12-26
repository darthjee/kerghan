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
  (`varchar(255)`), `name_key`, `created_at` (`datetime`, from the injected `Clock`).
- `name` keeps the display spelling. `name_key` holds `labelKey(name)` (below) with a binary
  collation, `utf8mb4_0900_bin`.
- Unique index on (`issue_id`, `name_key`), so the database and the code always agree. The default
  `utf8mb4_0900_ai_ci` would treat accented variants as duplicates. Index names follow
  `idx_<table>_<cols>`.
- **Only names are stored.** No color, description, GitHub label id or per-repository label
  catalogue.
- The link's base snapshot gains `base_labels` on `issues_github_links`: a JSON column with the set
  of names as last synced. `NULL` means the empty set.
- **Cascades.** Label rows are deleted with their issue, with their project and on `user.deleted`,
  in the same transaction as those rows. The lock order stays projects, issues, then links and
  markers; label rows are written under the issue lock.
- Unlinking keeps the issue's labels and drops `base_labels` with the link.
- **Release migration.** The migration that adds `base_labels` also sets `etag` to `NULL` on every
  link. Without it a `304` would mean "GitHub equals the base" and an existing link would not pull
  its labels until something else changed on GitHub.

### Name comparison

- One function, `labelKey(name)`, is NFC normalisation plus lower case: names are compared
  case-insensitively and accent-sensitively.
- The merge, duplicate rejection, unchanged-set detection, attach differences and the
  [next-issue](next-issue.md) label filters all compare by `labelKey`.
- `name` takes GitHub's spelling on a pull. A local edit that only changes case is no change.
- How GitHub itself compares names is not in its documentation; the contract spec records case
  handling.

## GitHub sync

Labels join the existing [reconcile](../../modules/issues/sync.md#reconcile). There is no new job,
trigger or marker table.

- **Reads.** Labels are read from the issue `GET` the reconcile already makes. There is no extra
  read call.
- **Merge per label** against the base snapshot, comparing by `labelKey`. For each name in the local
  set (L), the base (B) or GitHub's set (G), the value compared is "present or not":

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

### Writes

- Writes are per label, built from the diff only. A `labels` field is never sent on the issue
  `PATCH`, since a full replace can overwrite a concurrent GitHub change.
- Removals go first, to stay under GitHub's per-issue maximum: one
  `DELETE /repos/{owner}/{name}/issues/{number}/labels/{name}` per name. Additions follow, with one
  `POST /repos/{owner}/{name}/issues/{number}/labels` whose body is `{ labels }`.
- A `404` on a removal means the label is already removed: it is a success, as for
  `removeBlockedBy`.
- Both are new writer operations, `addLabels` and `removeLabel`, on
  `IntegrationsGithubIssueWriter`, injected only by the issues sync service. The write allowlist
  grows from three endpoints to five. Anything else is still rejected before a call.
- A `301` on a label write is not followed: it is `unavailable{redirect}`, which is transient. A
  rename of the repository is already picked up by the preceding `GET`.
- `github_updated_at` keeps coming from the `PATCH` or the `GET`. `etag` is set to `NULL` after any
  label write.
- A partial failure commits what was pushed to the base. The rest stays different from the base and
  the marker is kept. Retries are safe, since both calls are idempotent.

### Permissions

- Label writes use `{ issues: write }`, the set the writer already mints. There is no new GitHub App
  permission and nothing for installations to re-accept. Reads keep
  `{ issues: read, metadata: read }`.

### Unknown labels and weak credentials

- Adding a label the repository does not have relies on GitHub creating it. This is not in GitHub's
  documentation; the contract spec records it. Kerghan never creates, edits or deletes repository
  labels by itself.
- After the `POST`, every added name must appear in the returned labels, compared by `labelKey`. A
  missing one (silently dropped), or a `403`, ends the link `sync_failed` with reason `forbidden`.
- A `422` on a label write (rejected name, archived label, too many labels) ends the link
  `sync_failed` with the reason `validation_failed`, a fifth link reason, with no retry. The local
  labels and the marker are kept; the user removes the label and retries the sync.
- Other refused or failing label writes follow the link-level rules of
  [retries and `sync_failed`](../../modules/issues/sync.md#retries-and-sync_failed).

### Rename and delete on GitHub

- There is no special handling. A rename is a removal of the old name plus an addition of the new
  one; a delete is a removal.
- The issue representation contains the label names, so a conditional `GET` is expected to answer
  `200` after either. This is not in GitHub's documentation for labels; the contract spec records
  it.

### Accepted limitation

- A label edit moves the marker's `updated_at`, and a GitHub label change moves the issue's
  `updated_at`, so either can tip the title, body or state conflict rule (E7). This is of the same
  family as the existing per-issue timestamp limitation.

## Editing API

No new route. The existing issue routes gain one field.

- `create.json` accepts `labels?: string[]` (default empty).
- `edit.json` accepts `labels?: string[]`, which replaces the whole set. An omitted field is
  unchanged; `[]` removes every label; `null` is rejected.
- A set equal to the stored one, compared by `labelKey`, writes nothing, creates no marker and
  bumps no revision (E12), so an edit that only changes case is no change. A change of labels
  updates the issue's `updated_at`.
- Every response that returns an issue, listing rows included, gains `labels`: an array of names,
  ordered by `labelKey`. Listing loads labels with one query per page, never one per issue.

## Limits and errors

- Each name is a string, trimmed, not blank, with length counted in code points. Wrong types answer
  `400 VALIDATION_FAILED` before any lookup or write, and messages never echo the value.
- Duplicate names in one request, compared by `labelKey`, are rejected with `400`.
- **Input limits:** at most 50 code points per name and 100 labels per issue. These are GitHub's
  limits in practice, not documented ones; the contract spec records what GitHub does.
- The names `.` and `..` are rejected, since they cannot be addressed in a URL path.
- **Stored values:** `name` is `varchar(255)`. Values pulled from GitHub are stored as GitHub returns
  them and are not subject to the input limits. A pulled `.` or `..` that the user removes cannot be
  pushed and follows the `validation_failed` rule.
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

None.

## Required tests

- Every row of the merge table (unit), including the same change on both sides.
- `NULL` `base_labels` equals the empty set; after the migration an existing link pulls its labels.
- A label edit of a linked issue bumps the marker in the same transaction; an unchanged set writes
  nothing; a `gone` link gets no marker.
- A marker revision change during the job skips pulled labels and re-enqueues `(race)`.
- Import and attach store GitHub's labels; attach with differing sets requires confirmation.
- The writer sends only the allowlisted changes and rejects any other field (unit, contract).
- Contract spec for the two label writes, with live-mode recording of auto-creation, case handling,
  `DELETE` of a label not on the issue, and the ETag after a rename or delete on GitHub.
- A silently dropped label and a `403` end `sync_failed` with `forbidden`; a `422` ends it with
  `validation_failed` and no retry, keeping the local labels and the marker.
- A partial failure commits only what was pushed and keeps the marker.
- `.` and `..` are rejected on input; accent variants are distinct labels and case variants are one
  `(db)`.
- `edit.json` replace, clear, omit and validation cases; duplicates answer `400`.
- Cascades on issue delete, project delete and `user.deleted` `(db)`.
- Two-user baseline and the route access matrix; the content canary finds no label name in logs.

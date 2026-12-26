# Issue: Refine the spec: issue labels and their GitHub sync

**Spec hub:** [docs/agents/specs/next-workable-issue/specs.md](docs/agents/specs/next-workable-issue/specs.md)

## Description
Refine the labels part (`labels.md`) of the next-workable-issue spec (#746): data model, per-label three-way merge with GitHub, reuse of the reconcile job, limits, errors and the editing API and UI. This is a documentation change only. The hub is the source of truth.

## Problem
Kerghan issues have no labels, and the next-issue route relies on them to express phases. `labels.md` leaves six questions open: the GitHub operations, the permissions, unknown labels and weak credentials, limits, name comparison, and rename or delete on GitHub.

## Expected Behavior
- `labels.md` carries the decisions below, with its "Open questions" section emptied or removed.
- `frontend.md` words the new `validation_failed` link reason.
- The hub lists the new link reason and the wider write allowlist under its revisited decisions.
- The `## Fold map` still covers every part and section.
- The hub's `Status` stays `Drafting`, unless this is the last enhancement to close; then it is `Ready`.

## Solution

### GitHub operations

- Labels are read from the issue `GET` the reconcile already makes. No extra read call.
- Writes are per label, never a `labels` field on the issue `PATCH` (a full replace can overwrite a concurrent GitHub change): removals with `DELETE /repos/{owner}/{name}/issues/{number}/labels/{name}` (one per name), then additions with one `POST .../issues/{number}/labels` body `{ labels }`. Removals go first, to stay under GitHub's per-issue maximum.
- A `404` on a removal means already removed: success (as for `removeBlockedBy`).
- Both are new writer operations (`addLabels`, `removeLabel`) on `IntegrationsGithubIssueWriter`, injected only by the issues sync service. The write allowlist grows from three endpoints to five.
- A `301` on a label write is not followed (`unavailable{redirect}`, transient). A rename is already picked up by the preceding `GET`.
- `github_updated_at` keeps coming from the `PATCH` or `GET`; `etag` is set to `NULL` after any label write.
- A partial failure commits what was pushed to the base; the rest stays different from the base and the marker is kept. Retries are safe (both calls are idempotent).

### Permissions

- `{ issues: write }`, the set the writer already mints. No new GitHub App permission and nothing for installations to re-accept. Reads keep `{ issues: read, metadata: read }`.

### Unknown labels and weak credentials

- Adding a label the repository does not have relies on GitHub creating it (not documented; to be recorded by the contract spec). Kerghan never creates, edits or deletes repository labels by itself.
- After the `POST`, every added name must appear in the returned labels. A missing one (silently dropped) or a `403` ends the link `sync_failed` with reason `forbidden`.
- A `422` on a label write (rejected name, archived label, too many labels) ends the link `sync_failed` with a new reason, `validation_failed`, with no retry. The local labels and the marker are kept; the user removes the label and retries. This adds a fifth link reason, so the spec must list it under the hub's revisited decisions.

### Limits

- Input: at most 50 code points per name and 100 labels per issue (GitHub's limits in practice; not documented). `.` and `..` are rejected, since they cannot be addressed in a URL path.
- Stored: `name` is `varchar(255)`; values pulled from GitHub are not subject to the input limits. A pulled `.` or `..` that the user removes cannot be pushed and follows the `validation_failed` rule.
- `base_labels` is a JSON column on `issues_github_links`.

### Name comparison

- One function, `labelKey(name)` = NFC normalisation plus lower case: case-insensitive, accent-sensitive.
- `issues_labels` gains `name_key`, with a binary collation (`utf8mb4_0900_bin`), and the unique index is (`issue_id`, `name_key`), so the database and the code always agree. The default `utf8mb4_0900_ai_ci` would treat accented variants as duplicates.
- Merge, duplicate rejection, "unchanged set" detection, attach differences and the next-issue label filters all compare by `labelKey`.
- `name` keeps the display spelling: a pull takes GitHub's; a local edit that only changes case is no change.

### Rename and delete on GitHub

- No special handling. A rename is a removal of the old name plus an addition of the new one; a delete is a removal. The issue representation contains the label names, so a conditional `GET` is expected to return `200` after either (not documented for labels; record it in the contract spec).

### Accepted limitations

- A label edit moves the marker's `updated_at`, and a GitHub label change moves the issue's `updated_at`, so either can tip the title, body or state conflict rule (E7). Same family as the existing per-issue timestamp limitation.

### Tests to add to the part

- Contract spec for the two label writes, with live-mode recording of: auto-creation, case handling, `DELETE` of a label not on the issue, and the ETag after a rename or delete.
- Silent drop, `403` and `422` outcomes; partial failure; `.` and `..`; accent and case variants `(db)`.

- Label names in responses are ordered by `labelKey`.

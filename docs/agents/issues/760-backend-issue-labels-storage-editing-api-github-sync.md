# Issue: Backend: issue labels (storage, editing API, GitHub sync)

**Spec hub:** [docs/agents/specs/next-workable-issue/specs.md](docs/agents/specs/next-workable-issue/specs.md)

## Description
This issue implements part of the spec for #751. The spec hub is the path in this issue's `**Spec hub:**` pointer. The hub is the technical source of truth: where it and this issue disagree on technical detail, the hub wins.

**Implements:** [labels.md](docs/agents/specs/next-workable-issue/labels.md)

### Scope boundaries

- In: everything in `labels.md`, backend only.
- Out: the next-issue label filters (#763), bulk import (#762, which reuses the label writing built here), the UI (#764), and the permanent docs (#752).
- The cross-project title search (`search.json`) and the dependency objects are not issue objects, so they gain no `labels`.

### Dependencies

None. The #739 backend (#744) is already merged.

### Agents

Backend implements. The security and data-access reviewers check the result.

## Problem
Kerghan issues cannot carry labels, so the next-workable-issue route (#746) has no way to filter by phase. This adds labels to Kerghan issues, on linked and unlinked issues, synced two-way with GitHub for linked ones.

## Expected Behavior
- Behaves as [labels.md](docs/agents/specs/next-workable-issue/labels.md) describes, including access, limits, rate limits and logging.
- The tests in its "Required tests" section pass.

### Testing strategy

- The "Required tests" of `labels.md`, with the `(db)` ones in the database-backed tier.
- The contract spec follows the existing `KERGHAN_GITHUB_CONTRACT_LIVE` opt-in. Running it live needs a real token and a repository, so it is not required to accept this issue; the fake-backed run is. Behaviour GitHub does not document (auto-creation, case handling, removing an absent label) stays marked as unverified until someone runs it live.

### Edge cases

- A label name is URL-encoded as one path segment in the `DELETE` call (names may contain `/`, spaces, `#` or `?`).
- GitHub names that share a `labelKey` are collapsed to the first one. A removal uses the spelling GitHub returned in the same job.
- A pulled name longer than 255 characters does not fit the column. It is ignored as if absent, so it is neither stored nor removed from GitHub. GitHub's own limit makes this unexpected.

## Solution
- Add the `issues_labels` table, `base_labels` on the link and the release migration that clears `etag` on every link.
- Add `labels` to `create.json`, `edit.json` and every issue response.
- Sync labels through the existing reconcile, with the `addLabels` and `removeLabel` writer operations and the `validation_failed` reason.
- Take GitHub's labels on import and attach.

- Carry the `**Implements:**` links above to the hub sections this issue implements.

### Design choices within the spec

- One PR. A local-only first half was rejected: it would add states the spec does not define.
- `labelKey` is a single pure function that uses the locale-independent `toLowerCase()` after NFC.
- `name_key` is `varchar(512)`: lower-casing can lengthen a string, so a 255-character pulled name may not fit in 255. The unique index stays within MySQL's key limit.
- Label storage, merge and write logic go in new files. `issues.service.ts`, `issue-links.service.ts` and `issues-sync.service.ts` are at or near the 300-line limit, so they only delegate.

### Backward compatibility

- Additive for API clients: a new optional request field and a new response field.
- The migration that adds `base_labels` clears `etag` on every link, so the next reconcile of each link reads the issue in full once. Its `down` drops what `up` added; the cleared `etag` values need no restore.
- No new GitHub App permission.

### Performance and security

- A listing page loads labels with one query.
- A label write costs one call per removed name plus one for the additions, only when the sets differ.
- Label names are never logged or echoed in errors, and only the issues sync service injects the writer.

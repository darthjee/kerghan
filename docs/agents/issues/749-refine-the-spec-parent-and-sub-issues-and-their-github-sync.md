# Refine the spec: parent and sub-issues and their GitHub sync

**Spec hub:** [docs/agents/specs/next-workable-issue/specs.md](docs/agents/specs/next-workable-issue/specs.md)

## Description

The epic filter needs a parent/sub-issue relationship between Kerghan issues, synced with GitHub's native sub-issues. To settle: data model, GitHub API and permissions (verify against GitHub's docs), sync when only one side is linked or imported, cycles and depth.

This issue refines the spec for #746. The spec hub is the path in this issue's `**Spec hub:**` pointer. Read the hub first; it is the source of truth.

### What to do

- Refine the part or parts named below, in place, in the hub's directory:

- The parent/sub-issues part.

- Keep the hub's `## Fold map` in step with the changes: every part or section keeps a destination, or `drop`.
- If this is the enhancement that closes last, set the hub's `Status` to `Ready`. Leave it `Drafting` otherwise.

## Expected Behavior

- The named parts are refined and consistent with the rest of the hub.
- The `## Fold map` still covers every part and section.
- The hub's `Status` is `Ready` only once the last enhancement has closed.

## Dependencies

Blocked by the generation sub-issue of this split: the spec hub must exist.

## Solution

These answer every open question of `sub-issues.md`. Apply them to that part, and drop its "not yet confirmed" note and open-question list.

GitHub sources: [REST sub-issues](https://docs.github.com/en/rest/issues/sub-issues), [adding sub-issues](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/adding-sub-issues).

### GitHub endpoints and data model

- **One parent per issue.** The docs imply it (`replace_parent`, a single "get parent" object). The unique index is on `child_issue_id` alone; `409 ISSUE_PARENT_ALREADY_SET` stays.
- Operations (`{number}` is an issue number, `sub_issue_id` is the child's global id, already stored as `github_issue_id`):

  | Operation | Service | Request |
  | --- | --- | --- |
  | `getParentIssue` | `IntegrationsGithubService` | `GET /repos/{owner}/{repo}/issues/{childNumber}/parent` |
  | `addSubIssue` | `IntegrationsGithubIssueWriter` | `POST /repos/{owner}/{repo}/issues/{parentNumber}/sub_issues`, body `{ sub_issue_id }` |
  | `removeSubIssue` | `IntegrationsGithubIssueWriter` | `DELETE /repos/{owner}/{repo}/issues/{parentNumber}/sub_issue`, body `{ sub_issue_id }` |

- The sub-issue list and reprioritize endpoints are not used: sub-issue order is not stored, and "which are the sub-issues of X" is a local reverse query.
- **Permissions:** the Issues repository permission, `read` for the get and `write` for add and remove. These are the existing permission sets; nothing new is requested. Confirm with a contract spec that has an opt-in live mode, as in #739, including what "get parent" answers when there is no parent (assumed `404`).

### Sync

- **The child side owns the relationship:** set and remove bump the pending marker of the child's link. The path of a write uses the parent's repository and number.
- A job pushes queued removals first, then pending creates, then pulls. Removals are in-memory and best-effort, as in #739; a queued removal is discarded when the pair is set again or either side is unlinked. `404` on removal is success.
- **Outcomes:** `201` sets `synced_at`. A `422` where GitHub already reports that parent counts as synced. `403` gives `forbidden`, other refusals `validation_failed`, transient failures `retries_exhausted`, within the module's existing retry budget.
- **GitHub has another parent than a pending local one:** `replace_parent` is never sent. The push is refused and the row shows `validation_failed`; nothing on GitHub is overwritten. The user removes the local parent, and the next pull brings GitHub's. This follows #739: problems are surfaced, never auto-corrected.
- **Pull** calls "get parent" on every reconcile of the child's link and never relies on the ETag or `parent_issue_url`, since GitHub does not document whether a parent change alters the ETag. This costs one extra call per reconcile. A "no parent" answer is trusted only when the issue `GET` of the same job succeeded.
- A synced row is removed by the pull only while both sides are linked and syncable. When GitHub moved the child to another parent, the old row is deleted before the new one is created.
- A GitHub parent that maps to none of the user's linked issues is ignored, as is one that would close a local cycle.

### Across repositories and owners

- GitHub allows sub-issues across repositories of **the same owner only**.
- Kerghan accepts any two of the caller's issues. A linked pair whose repositories have different owners (compared case-insensitively) is local-only: never pushed, never removed by a pull, and reported with `syncState` `local`.

### Cycles and limits

- **Cycles are refused:** `422 ISSUE_PARENT_CYCLE`. A hierarchy is a tree. (#739 accepts dependency cycles; that does not change.)
- **Limits mirror GitHub's**, as fixed constants: 100 sub-issues per parent (`409 ISSUE_SUB_ISSUES_LIMIT_REACHED`) and 8 nested levels, meaning an issue has at most 8 ancestors, counting the whole subtree being attached (`409 ISSUE_PARENT_DEPTH_EXCEEDED`).
- A pull applies GitHub's relationships even past these limits (the cycle rule still applies).
- Check order on set: `404`, self-parent, already set, cycle, depth, sub-issue count.
- Set runs in one transaction that locks the caller's live project rows in ascending id order, so two concurrent requests cannot create a cycle or pass a limit. A pull that creates a row checks for cycles under the same lock.

### `epic` filter

- It covers **every descendant**, not only direct sub-issues, so nested epics work. The walk is bounded by the depth limit. The `epic` issue itself is not a candidate. The walk may pass through issues of other projects of the caller; only issues of the requested repository are candidates.
- Update the wording in `next-issue.md` and the hub's "Product decision" to match.

## Consistency changes elsewhere in the hub

- `specs.md` "Revisited decisions": the write allowlist also gains `POST .../sub_issues` and `DELETE .../sub_issue` (body `sub_issue_id` only).
- `frontend.md`: the parent panel shows the three new refusals inline and the `failed` sync badge; "Set parent" uses the existing `POST /issues/search.json` picker.

## Scope

Spec only, no code. Out of scope: ordering of sub-issues, a sub-issue progress summary, adding sub-issues from the parent's page, and any workflow tied to a parent's state.

## Backward compatibility

Purely additive: a new table, new routes, and `parent` and `subIssueCount` on issue responses.

## Additional required tests

- Cycle (direct and indirect), depth and count refusals, and concurrent sets `(db)`.
- A cross-owner pair is never pushed or removed and reports `local`.
- A conflicting GitHub parent ends in `validation_failed` with no `replace_parent` sent.
- The `epic` filter includes nested descendants.

# Next workable issue: Bulk import

Part of [the hub](specs.md). The user imports a repository's open GitHub issues into its project in
one action. This revisits existing decisions: bulk import is out of scope in v1 and import is one
issue at a time ([GitHub link](../../modules/issues/github-link.md#creating-a-link)).

The same rules also assume one link is created at a time, and reject a project-level "unlink all"
on that basis ([unlinking](../../modules/issues/github-link.md#unlinking)). This feature ends that
assumption. #746 does not include "unlink all", so this spec adds none; see
[Open questions](#open-questions).

## Route

```text
POST /projects/:projectId/issues/import-open.json
```

It follows [every route rule](../../backend/routes/issues.md#every-route) and takes no body: the
repository is always the project's.

Refusals before any GitHub call, with the existing codes: DTO validation (`400`), rate limit
(`429 ISSUE_LINK_RATE_LIMITED`), access check (`404`), `409 ISSUES_LIMIT_REACHED` when the project
is full, `409 PROJECT_HAS_NO_REPOSITORY`, `409 PROJECT_REPOSITORY_UNAVAILABLE`. GitHub failures use
the answers of [link creation](../../backend/routes/issues/github-link.md#github-failures-on-link-creation-e57-to-e60).
Whether those failures and the result counts are in this response depends on how the import runs
(open).

## Import rules

The rules of the single import apply to each issue.

- Only **open** GitHub issues are imported.
- Pull requests are skipped (E3).
- A GitHub issue this user already linked, in any project, is skipped. The unique index decides
  races, and a duplicate is a skip, not a failure.
- The issue cap (`KERGHAN_ISSUES_MAX_ISSUES_PER_PROJECT`) is respected under the project row lock:
  importing stops at the cap, and what was already written stays.
- Each issue gets GitHub's title, body, state and labels; the base snapshot equals them; the link
  is `linked` with `etag` `NULL`. No marker is created and nothing is written to GitHub.
- No GitHub call is made while a lock is held. Writing is under the project row lock, with the
  repository re-checked (`409 PROJECT_REPOSITORY_CHANGED`, E62).
- Running it again imports only what is new, so a partial import is finished by repeating it.

## Project refresh

The existing project refresh (`refresh.json`, T3) also picks up new open issues, with the rules
above. It keeps reconciling the existing links as today. A project with no links now also lists the
repository's issues. A failure to list does not undo or block the reconciles.

## Access, credentials, rate limits and logging

- **Access:** the module's single access check; imported issues belong to the path's project.
- **Credentials:** a new listing operation on the `GET`-only `IntegrationsGithubService`, with the
  project owner's integration chosen as in
  [integration selection](../../modules/issues/sync.md#integration-selection) and a GitHub App
  token of `{ issues: read, metadata: read }`. The path comes from the stored repository row. No
  redirect or pagination address off `https://api.github.com` is followed, and none gets the
  credential.
- **Rate limits:** one `import-open.json` call counts once in the link window
  (`KERGHAN_ISSUES_LINK_MAX_PER_WINDOW`). A GitHub rate limit follows the per-integration pause.
- **Logging:** internal ids, outcome kind and counts only. Never a title, body, label name,
  owner/name or URL.

## Open questions

For the selection and claiming enhancement (#750):

- [ ] Whether the import runs inside the request or in a worker job (`202`), and how the user
  learns the outcome (imported, skipped, stopped at the cap, failed).
- [ ] GitHub's listing endpoint for this: pagination, page size, response size cap, and whether it
  returns labels and parent information.
- [ ] Which issues are kept when the cap is reached (oldest first would match the default
  ordering).
- [ ] Imported issues have no blocked-by or parent data until they are reconciled, and a refresh
  skips links synced under 60 seconds ago. Whether the import enqueues a reconcile per new link,
  and what that costs in GitHub calls.
- [ ] An issue the user unlinked and kept in Kerghan would be imported again as a second Kerghan
  issue. Whether that is accepted (product decision).
- [ ] The project refresh has no rate limit today. Whether listing needs one, or a cooldown.
- [ ] Whether a project-level "unlink all" is wanted now that links are created in bulk (product
  decision).

## Required tests

- Pull requests, closed issues and already linked issues are skipped; a second run imports only new
  ones.
- The cap stops the import without overshooting, also with concurrent creations `(db)`.
- A concurrent single import of the same issue yields one link and no error `(race)`.
- Values, labels and base snapshot are GitHub's; no marker and no GitHub write.
- Each refusal and GitHub failure, with no GitHub call for a full project, no repository or an
  Unavailable one.
- A project refresh picks up new issues and still reconciles existing links.
- Pagination never follows an address off `api.github.com`; contract spec for the listing.
- Route access matrix, link rate-limit window, and the content canary in logs.

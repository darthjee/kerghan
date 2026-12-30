# Product Definitions

**Status: partial.** The high-level flow (login, repo selection, on-demand issue fetching) is
decided — see [Flow](flow.md), and so are [integrations](#integrations),
[repositories](#repositories) and [issues and projects](#issues-and-projects). Entity definitions, an ownership chain, and role definitions for
the label-rule data model still don't exist, because that model is still open. This file
is the canonical place for the `product-owner`, `data-access`, and `security` agents to check
"is this decided yet?".

## What's already decided (see [Flow](flow.md) for the full context)

- **What Kerghan is**: a GitHub issue monitoring/dashboard app. Users log into Kerghan itself
  (username/password, a JWT `access_token` cookie, and a rotating refresh token kept in an
  httpOnly cookie — not GitHub OAuth) via the frontend's login modal, either directly or by having an already-logged-in device
  approve the login through the device-authorization flow (see `docs/agents/modules/auth.md`),
  and register the repos/orgs they care about.
- **Core value**: label-based attention triage — surfacing which tracked repos "need attention"
  based on issues carrying certain labels, across every repo a user tracks, in one place.
- **Multi-tenant**: each user account registers its own set of repos/orgs to monitor — unlike a
  single shared dataset.
- **What the backend persists**: account/login state (including an optional GitHub handle), each
  user's [integrations](#integrations) (labelled, encrypted GitHub credentials), and each user's
  [repositories](#repositories): a per-user snapshot of **every** GitHub repository seen in a
  sync, with a mark for the ones the user added. The snapshot includes the metadata of private
  repositories the user never added; its lifetime is bounded (see
  [Repositories](#repositories)), and each user's own [projects and issues](#issues-and-projects)
  with their links to GitHub issues and, for a linked issue only, a snapshot of its GitHub data.
  Fetched GitHub issue data (what the frontend reads live) is **not** persisted by default — see
  "Issue fetching model" below.
- **Issue fetching model**: on demand, live, fetched **client-side** by the frontend directly
  against GitHub's public REST API — not by the backend. This is what lets the backend stay idle
  between visits and moves GitHub's unauthenticated rate limit (60 requests/hour per source IP)
  from being shared across every Kerghan user (if the backend fetched) to being scoped to each
  user's own browser IP instead. Refresh is manual (user-triggered), not automatic/polled. The
  one exception is a *linked* Kerghan issue ([Issues and Projects](#issues-and-projects)): the
  backend reads and writes its GitHub issue with the owner's credential, inside the Integrations
  module.
- **GitHub access**: fetched issue data is still read unauthenticated and client-side,
  public-repo data only. Users can store GitHub credentials (Personal Access Token, OAuth App
  authorization, GitHub App installation) as [integrations](#integrations), which are the
  **only** allowed GitHub credential storage. The backend uses them to list repositories (see
  [Repositories](#repositories)) and to sync linked issues (see
  [Issues and Projects](#issues-and-projects)); nothing uses them to fetch issues for the
  dashboard yet (see "Deferred").
- **Frontend surface**: a dashboard/analytics view (issue volume, age, label breakdowns, "needs
  attention" lists), not just CRUD forms — API design should be aggregation-friendly.
- **No file uploads, no GitHub webhooks.** An admin-role-gated UI is allowed (the admin role, its
  `@AdminOnly()` guard and the admin user-lookup/recovery-link tool, defined in
  [Admin and events](modules/auth/admin-and-events.md)) — this is not general admin-panel
  scaffolding, just narrowly-scoped tooling gated behind `@AdminOnly()`.
- **Env vars for the framework**: simple env-driven config, read once at boot (no hidden env
  reads inside classes) — `KERGHAN_SECRET_KEY` (session/cookie signing, backing the login
  described in [Flow](flow.md)), `KERGHAN_ALLOWED_ORIGINS` (CORS allowlist, falling back to `FRONTEND_BASE_URL`'s origin —
  format and production wildcard rule in [Environment Variables](environment-variables.md)),
  `NODE_ENV`/`DEBUG`.

## Integrations

The full definition is in the
[Integrations module](modules/integrations.md).

- **Entity**: an `Integration` is a labelled GitHub credential slot. It is owned by exactly one
  user, and a user can have many (up to a configurable cap). Each has a `provider` (`github`), a
  `type` (`pat`, `oauth_app` or `github_app`), a user-defined label unique per user, and a
  status (`active`, `invalid`, `expired`, `undecryptable`).
- **Access rules**: only the owner can see or manage an integration. Another user's integration
  answers 404, like a missing one. Admins get no access to anyone's integrations.
- **Secrets**: encrypted at rest (AES-256-GCM, with a dedicated `KERGHAN_INTEGRATIONS_KEY`),
  never returned by the API, never logged; the owner only sees a masked hint.
- **Credential storage boundary**: integrations are the only allowed way to store GitHub
  credentials. Any other way still needs its own product decision.

## Repositories

The full definition is in the [Repositories module](modules/repositories.md).

- **Entity**: a repository row belongs to exactly one user and is unique per (user, GitHub
  repository id). The same row is the stored snapshot of the GitHub repo and records whether the
  user **added** it to Kerghan (`added_at`), so the tracked-repo part of the data model is
  settled. A row reads **Added**, **Not added**, **Unavailable** (added, but no source returns it
  any more) or **Unknown** (added, but its only sources failed or were never synced).
- **Sources**: the listing merges every integration of the user and the public repositories of
  the optional GitHub handle on their account, deduplicated by GitHub repository id. Every GitHub
  call is made by the backend; the frontend only talks to Kerghan's API.
- **Sync**: on demand and asynchronous, when the last one is older than a staleness TTL or when
  the user hits Refresh. There is no background polling.
- **Access rules**: user-scoped like integrations. Another user's repository answers 404, like a
  missing one; admins get no access.
- **Private metadata**: kept only while a source can still see it. Not-added repos left with no
  source are deleted; added ones stay, shown Unavailable, so the user's choice is not lost.
  Exception: the rows of an integration that is not usable are kept until it is fixed or deleted.
  An added private repo whose integration was deleted reads Unavailable only until the next sync
  fills its link with a usable integration that returns it.
- **Not included**: removing an added repo, adding a repo by `owner/name`, issues, label rules,
  org-wide tracking, scheduled sync.

## Issues and Projects

The full definition is in the [Issues and Projects module](modules/issues.md)
and its [routes](backend/routes/issues.md).

- **Entities**: a **project** is the home of issues, owned by one user and private, optionally
  connected to one of the user's added repositories (no repository means a non-code project). A
  Kerghan **issue** belongs to exactly one project and may be linked one to one to a GitHub issue
  of the project's repository.
- **Persistence**: Kerghan persists its own projects, issues, links and sync markers and, for a
  linked issue only, a snapshot of its GitHub data. Fetched GitHub issue data stays "not
  persisted by default"; "Opt-in issue persistence" (see "Deferred") is a different, still
  deferred feature.
- **GitHub access**: the backend reads and writes GitHub for linked issues with the project
  owner's integration credential, inside the Integrations module, as a narrow exception to
  "read by the browser". Background workers keep each linked pair in sync both ways, on demand
  only (no polling).
- **Access rules**: user-scoped. Another user's project or issue answers 404, like a missing
  one; admins get no access.
- **Phases are labels**: Kerghan issues have labels, linked or not, synced both ways with
  GitHub for linked ones. Only label names are stored. Moving an issue between phases is editing
  its labels; Kerghan enforces no workflow.
- **Epics are parent issues**: an issue can be a sub-issue of another of the user's issues,
  mirroring GitHub's native sub-issues.
- **Bulk import**: the user can import a repository's open GitHub issues in one action, and a
  project refresh also picks up new ones. An issue the user unlinked is not imported again.
- **Next workable issue**: one route returns the next issue of a repository that is open, matches
  the caller's label and epic filters, has no open blocker and is not claimed, ordered by the
  caller's priority labels, then oldest first (no ranking is stored). It never calls GitHub, and is
  meant for a person or an agent that works on an issue and asks for the next one.
- **Claims**: that route can claim the issue it returns, as an optional lease (1 hour by default,
  24 hours at most), renewable and releasable, local to Kerghan and never synced to GitHub.
- **Not included**: a stored priority ranking, saved queues, workflow enforcement, periodic sync
  and webhooks, API tokens (access is the session login), sharing and members, a per-project issue
  number, and removing an added repository (which must refuse with `409` while a live project uses it).

> Folded from spec `docs/agents/specs/next-workable-issue/specs.md` by #752.

## Default user

The full definition is in
[Default user and automatic login](modules/auth/default-user.md).

- **What it is**: an optional user defined by environment variables (`KERGHAN_DEFAULT_USER_*`),
  created or synchronized at every boot. The environment is its source of truth, so its
  username, email, password and admin flag cannot be edited through the API (`409`), and its
  password cannot be recovered or reset. Its approval status is managed too: always `approved`,
  and an admin cannot deny it (`409`). Off by default.
- **Automatic login** (optional, a second flag): a browser with no valid session is logged in
  as the default user when the frontend calls `status.json`, with a real session. It is limited
  to an IP allowlist (loopback only by default) and refuses to boot in production
  (`STAGE=production`) without an explicit opt-in.
- **Audience**: aimed at the [standalone distribution](standalone.md), where a fresh
  installation opens already logged in as an admin, published on loopback only. Turning it on in
  a production deployment (for example Render) is not planned.
- **Not included**: more than one default user, removing the user when the feature is turned
  off, and changes to the demo-user seed.

## User approval

The full definition is in
[User approval](modules/auth/user-approval.md).

- **What it is**: every user has a status, `pending`, `approved` or `denied`, and only approved
  users can use Kerghan. The optional `KERGHAN_USER_APPROVAL_REQUIRED` flag (off by default)
  makes new registrations start `pending` until an admin approves them. The flag never changes
  existing users.
- **Admin review**: always available, whatever the flag says. Admins filter users by status,
  approve pending users, and deny any account except their own and the default user (reject a
  pending user, ban an approved one). Any admin may deny another admin (an accepted risk).
- **`denied` is final**: there is no un-deny. A denied user is logged out everywhere on the next
  request, and is told they were denied only when logging in with the right password.
- **Not included**: notifications, pagination of the admin listing, un-deny.

## Deferred (future, not current scope)

- **Default-user indicator in the frontend**: hiding logout or showing that the session came
  from an automatic login, and disabling the inputs the environment manages. Not built; the
  frontend sees a normal logged-in user.

- **Opt-in issue persistence**: persisting fetched issues to MySQL, only when a user opts in
  (e.g. for history/trend views). Not built, and distinct from the issues Kerghan stores for
  [Issues and Projects](#issues-and-projects).
- **Historical/trend collection**: volume-over-time or similar views, which depend on the
  opt-in persistence above. Not built.
- **Using integration credentials for fetched issues**: credentials are used by the backend to test
  a connection, list GitHub App installations, list repositories (see
  [Repositories](#repositories)) and sync linked issues (see
  [Issues and Projects](#issues-and-projects)), but nothing uses them to fetch the issues the
  dashboard shows. Backend proxying of those calls with a user's integration, and reading the
  issues of private repositories with it, are not built.

## What's still open

- **Label rules and org-wide tracking**: the tracked-repos part of the data model is settled (see
  [Repositories](#repositories)); how label rules are modeled and scoped per account, and whether
  a whole organization can be tracked as one entry, are still open.
- Everything downstream of them: the "needs attention" entities, ownership chain for rules, role
  definitions, editing rules, the real API endpoint shape for issues.

## Once the data model is decided

Rewrite this file following the shape `majora-2/docs/agents/product.md` uses as a reference:
entity definitions, ownership chain, role definitions, and editing rules. At that point, also:

- Update `docs/agents/index.md`/`summary.md` to describe this file's real content instead of
  pointing at a stub.
- Write `docs/agents/access-control.md` (or fold access rules into this file, matching whichever
  shape the real model calls for).

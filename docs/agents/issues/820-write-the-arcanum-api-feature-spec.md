**Spec hub:** [docs/agents/specs/arcanum-api/specs.md](docs/agents/specs/arcanum-api/specs.md)

## Context

Issue #807 defines the product decisions and scope for the stored issue-phase projection and fixed GitHub operations exposed to Arcanum through Kerghan. This issue creates the shared technical specification before implementation issues are created. The spec hub is the path in this issue's `**Spec hub:**` pointer. Issue #807 is the source for settled product decisions; do not reopen them unless a material contradiction or missing product decision is discovered.

## What to do

- Create the spec hub and concern-based parts under the path in the pointer. Specify the data model and backfill; phase calculation, updates and recalculation; the CLI device-authorization/bearer-token extension; the typed endpoint contracts and operation allowlist; authentication, authorization and integration selection; rate limits, errors and partial-write behavior; pagination/limits; frontend needs for phase read/set/filter; compatibility; and required tests.
- Preserve the distinctions in #807: phase is a stored projection; `monitor` requires an open matching PR and cannot be set manually; phase-setting changes only the three phase labels; browser cookie auth remains unchanged; GitHub credentials never leave Kerghan; no generic GitHub passthrough, webhook, polling, Git operation, or unrelated GitHub persistence is introduced.
- Refine technical endpoint names, DTOs, pagination, and implementation boundaries as needed without broadening the operation allowlist or changing product decisions.
- Define ownership and access checks around the authenticated user's accessible Kerghan project/repository and its usable integration. Specify safe GitHub error mapping, token/secret handling, abuse protection, and tests for cross-user access, expiry/refresh/revocation, insufficient permissions, rate limits and partial failures.
- Start a complete `## Fold map` mapping every hub section and part to permanent `docs/agents/` destinations or `drop`, using `docs/agents/specs.md` conventions. Set `Origin` to `#807` and `Folded by` to `#819`.
- Because this split has no enhancement issues, set the hub status to `Ready` in this same PR after validating the complete spec and fold map; add it to the Active specs table with status `Ready`.
- Do not create implementation issues in this issue. They are created by #821 after the spec is ready.

## Enhancement decisions

- **Spec preflight:** this is the issue that creates the declared spec hub, so the missing hub is expected. Treat spec-generation issues as exempt from the missing-spec check during enhancement (as `spec-preflight` already does); do not skip enhancement or plan implementation without a spec. Create and validate the hub here, then let #821 split implementation only after the hub is `Ready`.
- **Scope and alternatives:** this issue is documentation-only and captures the fixed, typed operation contracts from #807. Do not implement endpoints or create implementation issues here, and do not broaden the allowlist or revisit settled product decisions. Use the server-derived Kerghan resource targeting and usable associated integration rather than arbitrary GitHub targets or credentials supplied by Arcanum.
- **Testing:** put required tests next to the behavior in each spec part, including ownership/non-disclosure, CLI token lifecycle, phase precedence/recalculation, pagination, rate limits, permission failures, safe error mapping, and partial writes. Include compatibility checks for unchanged cookie authentication and phase backfill/update behavior.
- **Performance and security:** keep collection operations bounded and cursor-paginated, enforce per-user/client abuse limits, and keep credentials and raw upstream errors out of responses and logs. Do not promise cross-system atomicity; describe partial completion and safe retry behavior.

Use these defaults to resolve technical choices while writing the spec; document any justified deviation there rather than reopening the product decisions in #807:

- **Resource targeting:** accept Kerghan resource identifiers and derive GitHub owner, repository, and issue identifiers on the server from the authenticated user's accessible records. Do not accept arbitrary GitHub owner/repository strings or URLs as proxy targets.
- **Integration selection:** use only the authenticated user's usable integration associated with the selected repository/project. Fail closed with a safe, actionable Kerghan error if it is missing, invalid, or lacks permission; do not silently fall back to another integration or public GitHub access.
- **Collection contracts:** expose bounded, cursor-based pagination for list operations, with a documented maximum page size and stable ordering where GitHub supports it. Keep DTOs typed and independent of raw GitHub response shapes.
- **Writes and retries:** do not promise atomicity across Kerghan and GitHub. Make partial completion explicit, avoid automatic compensating writes, and make retries safe where the underlying operation permits it.
- **Error boundary:** map authentication, authorization, validation, not-found, conflict, rate-limit, and upstream failures to stable Kerghan errors; never return raw upstream error bodies or credentials. Include retry guidance only when it is safe and known.
- **Unknown product gaps:** #807 is authoritative for product scope. If authoring exposes a material conflict or truly missing product decision that cannot be resolved within that scope, stop and ask in this issue rather than inventing a product rule.

## Acceptance criteria

- The hub and listed parts provide an implementation-ready source of truth without reopening decisions settled in #807.
- The pipeline fields, complete fold map, required tests alongside the behavior they verify, and `Ready` status are present; the active-spec index agrees.
- Spec coverage supports deriving separate implementation issues for phase storage/lifecycle, CLI auth, fixed GitHub operations, and phase API/UI, with dependency and shared-contract boundaries made explicit.

## Dependencies

- None. This is the first issue in the spec pipeline.

## Enhancement question resolved

The spec hub is created by this issue. The missing-spec preflight must therefore exempt spec-generation issues during enhancement; enhancement must not be skipped and implementation planning must wait until the generated spec is validated and marked `Ready`. No product question remains open.



## Edge cases for the spec

The spec must settle these alongside the rules they belong to:

- **Fork pull requests:** only a pull request whose head branch lives in the linked repository counts for `monitor`, find-by-head-branch and head-branch deletion; a fork branch with the same name does not.
- **Head-branch deletion:** the fixed operation deletes only the head branch of the targeted pull request, never the repository's default branch or a free-form ref supplied by the client.
- **Mark ready:** GitHub offers this only through GraphQL, so use a fixed server-side mutation; this does not open a GraphQL passthrough.
- **Phase inputs:** unlinked issues, multiple phase labels, closed and reopened pull requests, and an unavailable or invalid integration during recalculation (the spec states what happens to the stored phase).
- **Several candidate integrations:** more than one usable integration may list the selected repository; the spec states which one a fixed operation uses, without retrying with another one.
- **CLI access gating:** bearer access follows the same account gates as browser sessions (user approval and denial, revocation, default-user rules), the approver can tell a CLI request from a browser one, and the spec states how the CSRF/origin guard treats bearer requests that carry no cookie.
- **Proxy caching:** every new endpoint is user-scoped or a live read, so the spec states its cache class so that Tent never serves one user's response to another.
- **Integration types:** the spec states the GitHub permission each operation needs per integration type, and what the identity operation returns for integrations that are not a user account (GitHub App installations).

## Autonomous decisions

- **Spec preflight:** enhancement proceeds although the declared hub does not exist yet (the missing hub has no git history and the issue is labelled `Spec Generation`, the same exemption `spec-preflight` applies, as this issue requests).
- **Scope boundaries:** documentation-only spec generation; no endpoints or implementation issues (stated in this issue and #807).
- **Alternative solutions:** not applicable (#807 already records the rejected alternatives and they are not reopened).
- **Edge cases:** the spec covers the cases listed under "Edge cases for the spec" (required by the testing list in #807).
- **Fork pull requests:** only head branches in the linked repository count (assumption: narrowest reading of #807's "open pull request in the linked repository").
- **Head-branch deletion:** limited to the targeted pull request's head branch, never the default branch (assumption: smallest destructive surface that meets #807's operation).
- **Backward compatibility:** phase storage and CLI bearer access are additive; browser cookie authentication is unchanged (stated in #807).
- **Testing strategy:** required tests sit next to the behavior in each spec part (`docs/agents/specs.md` convention).
- **Performance and security:** bounded cursor pagination, abuse limits, server-derived targets and safe error mapping, as listed under "Enhancement decisions".
- **Spec layout:** the hub is `specs.md` inside the feature folder, as the `**Spec hub:**` pointer declares, rather than a `README.md`; concern-based parts sit beside it (stated in this issue).
- **Spec parts:** parts are split so each unit of #807's epic breakdown can be implemented by reading only what it needs (`docs/agents/specs.md` "files split by concern" convention).
- **Integration selection:** candidates and their order follow the existing rule in `docs/agents/modules/issues/sync.md`, but a fixed Arcanum operation uses only the first candidate, with no fallback; the existing sync jobs keep their own fallback (stated under "Enhancement decisions": no silent fallback to another integration).
- **CLI authorization:** reuse the existing device-authorization approval and account session gates, with bearer and refresh credentials issued to CLI requests in place of cookies (existing convention in `docs/agents/modules/auth/device-authorization.md`).
- **Cache classes:** every new endpoint declares a cache class, and user-scoped or live reads are never shared from the proxy cache (existing caching convention).
- **New top-level folder:** not applicable (the spec lives under `docs/agents/`, owned by `architect`).

## Follow-ups

- The proxy operations widen the backend's use of GitHub credentials beyond the current wording in `CLAUDE.md` and `docs/agents/architecture/security.md`. The fold map should send the new rule to `architecture/security.md`; the root `CLAUDE.md` boundary is outside what a fold map can target, so it needs a separate update when the operations are implemented.

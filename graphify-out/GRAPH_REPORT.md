# Graph Report - seahorse  (2026-12-30)

## Corpus Check
- Large corpus: 1948 files · ~969,074 words. Semantic extraction will be expensive (many Claude tokens). Consider running on a subfolder.

## Summary
- 9289 nodes · 30548 edges · 325 communities (238 shown, 87 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 1210 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Repositories Listing
- Issues Module Core
- Frontend API Client
- Backend Test App Harnesses
- Integrations Encryption and Runner
- GitHub API Clients
- Integrations GitHub Test Support
- Frontend Issue Spec Builders
- Frontend Projects List
- Issue Sync
- Integrations Store and Module
- Workers and Logging
- OAuth App and Secrets
- Frontend Issue and App Pages
- Issue Controllers and Auth Context
- Issues Canary DB Specs
- Accounts and Admin
- Default User Bootstrap
- Auth E2E Specs
- Issues DB Seeds and Harness
- Frontend Issue Linking and Routes
- GitHub Issue Writer and Fakes
- Auth Controller and Cookies
- Project DTO Validation
- GitHub App Installation
- Device Authorization Requests
- Issue Links HTTP DB Specs
- Issue DTOs
- Dependencies and Sub-issues
- Parent and Dependency Sync
- Issue Search and Dependencies API
- Projects and Next Issue
- Issue Links Service
- Frontend Integration Panels
- GitHub App Config and Specs
- Issue Import
- Issue Response Mapping
- Sync Race and Restart Specs
- Frontend Repositories Page
- Integration Type Strategy
- validation: projects/securityStaticSpec.js
- issues: projects-api.types.ts
- root: Issue
- modals: LinkPanelHelper.jsx
- support: user.entity.ts
- claim: useRateLimitCountdown()
- picker: DescribedError()
- pat: pat.strategy.ts
- issues: IssueResponse
- support: build-integrations-test-app.ts
- integrations: integrations-github.service.ts
- release: fail()
- issues: issue-rate-limit-pauses.ts
- backend: backend/package.json
- root: NextIssueDto
- integrations: IntegrationsController.js
- support: integrations-harness.ts
- issues: IssueImportsService
- proxy: .load()
- scripts: smoke_test.sh
- support: auth.service.ts
- auth: token.service.ts
- support: githubIssue()
- show: ProjectPageHelperSpec.js
- proxy: PHPUnit\Framework\TestCase
- repositoryPicker: Projects.jsx
- helpers: IssuesHelperSpec.js
- repositories: repositories-response.ts
- repositories: RepositoriesController
- tests: FakeClock
- edit: ProjectEditHelperSpec.js
- frontend: frontend/package.json
- support: build-repositories-test-app.ts
- support: error-codes.ts
- support: oauth-state.service.ts
- support: import-fixture.ts
- migrations: idColumn()
- auth: auth.module.ts
- integrations: github-app-repo-caller.ts
- issues: RepositoriesService
- middlewares: CanonicalHostHeaderMiddlewareTest
- support: fake-github-client.ts
- migrations: issues-migrations.db-spec.ts
- integrations: integrations-key.ts
- races: sync-harness.ts
- support: issues-routes.access-matrix.e2e-spec.ts
- tests: cache-policy.interceptor.ts
- db-tier: db-tier-options.ts
- health: health.service.ts
- integrations: integration-credential-abuse-guard.service.ts
- support: parent-sync-fixture.ts
- backend: compilerOptions
- support: ref_express
- core: origin.guard.ts
- integrations: github-issue-request.ts
- scripts: bump_image.sh
- backend: dependencies
- auth: update-account.dto.ts
- tests: authorization-request.controller.e2e-test-support.ts
- .circleci: jobs
- dto: integration-label.ts
- support: github-app-e2e.ts
- support: mail-service-harness.ts
- oauth-app: oauth-app-config.ts
- bin: release_kerghan_standalone.sh
- helpers: AuthorizationRequestsHelper.jsx
- controllers: IntegrationsController
- support: DomainHashTestRequest
- mail: MailService
- root: FakeIssueSubIssuesService
- mail: template-registry.ts
- tests: sync-sources.db-spec.ts
- support: two-user-baseline.ts
- mail: mail.methods.ts
- controllers: AccountEditFormController
- root: repositories/entities/index.ts
- support: RuleLoaderTest
- scripts: render.sh
- repositories: HandleReconciler
- validation: fieldValidators.js
- helpers: LoginModalFormsHelper.jsx
- controllers: GithubHandleController.js
- body: IssueBodyMarkdown.jsx
- helpers: standalone/test/helpers/setup.bash
- .circleci: parameters
- link: LinkPanelController
- middlewares: Tent\Models\Response
- mail: mail.config.ts
- mail: mail.module.ts
- tests: repo-rows.ts
- scripts: verify_client_ip.sh
- .circleci: run
- root: services
- oauth: GithubAppLanding.js
- auth: make-admin.ts
- migrations: integrations-migrations.spec.ts
- bin: release_kerghan_assets.sh
- .circleci: image
- routing: HashRouteResolver.js
- polling: AuthorizationRequestPoller
- standalone: standalone/install.sh
- helpers: install_setup.bash
- backend: scripts
- tests: repositories-db-harness.ts
- root: context
- support: accountEditFormHelperExamples.js
- helpers: IntegrationsHelper.jsx
- controllers: IssuesController
- proxy: SharedRulesLayoutTest
- root: .search()
- tests: ref_fs
- support: CapturingLauncher
- .circleci: environment
- root: engines
- helpers: IntegrationsTableHelper.jsx
- dependencies: DependencyPanelController
- parent: ParentPanelController
- controllers: ProjectsController
- middlewares: CacheControlMiddlewareTest
- backend: frontend/eslint.config.mjs
- .circleci: yarn_project
- root: environment
- sync: BoundedRereadController
- middlewares: ProbeFallbackMiddlewareTest
- tests: lazy-module-loader.spec.ts
- support: http-exception-filter-harness.ts
- controllers: LoginModalController
- helpers: SessionsHelper.jsx
- proxy: HostHeaderForwardingTest
- proxy: RecoveryEmailRuleTest
- tests: ref_path
- tests: repositories.routes.canary.db-spec.ts
- bin: deploy_frontend.sh
- bin: image.sh
- .circleci: backend_db_tests
- .circleci: tags
- js: main.jsx
- link: useLinkClock.js
- navi: workers
- proxy: BackendSetCookieForwardingTest
- proxy: ClientIpForwardingTest
- backend: jest
- db-tier: db-tier.ts
- support: intruder-baseline.ts
- bin: release_kerghan.sh
- .circleci: steps
- root: kerghan_app
- helpers: CredentialFormHelper.jsx
- controllers: AdminUsersController
- routing: Route
- support: jsx-loader.mjs
- proxy: CallbackLandingRuleTest
- helpers: scripts/test/helpers/setup.bash
- core: LogContext
- migrations: 20260824120004-auth-seed-demo-user.ts
- tests: issues/tests/eslint-boundary.spec.ts
- types: deku-swarm.d.ts
- types: JobRegistry
- .circleci: workflows
- root: kerghan_db_tests
- helpers: completion.bash
- vault: services
- backend: nest-cli.json
- events: race-actions.ts
- tests: edge-cases.coverage.spec.ts
- tests: repositories/tests/eslint-boundary.spec.ts
- types: WorkersRegistry
- tests: fake-workers.service.spec.ts
- root: kerghan_prod_app
- root: kerghan_proxy
- helpers: release.bash
- vault: kerghan
- vault: options
- backend: resolutions
- migrations: 20260903120008-auth-create-authorization-requests.ts
- migrations: auth-add-users-status-migration.spec.ts
- root: RepositoryRecord
- .circleci: proxy_extension_tests
- .circleci: release-image
- root: standalone_tests_bash32
- root: kerghan_tests
- frontend: c8
- frontend: scripts
- helpers: release_standalone.bash
- vault: healthcheck
- vault: logs
- vault: phpmyadmin
- migrations: AuthAddUsersGithubHandle20261110120021
- migrations: 20261113120023-repositories-create-repositories-sources.ts
- migrations: 20261113120024-repositories-create-repositories-source-pages.ts
- migrations: 20261113120026-repositories-create-repositories-source-statuses.ts
- migrations: 20261120120027-issues-create-issues-projects.ts
- migrations: 20261120120029-issues-create-issues-github-links.ts
- migrations: 20261120120030-issues-create-issues-pending-writes.ts
- migrations: 20261124120032-issues-create-issues-dependencies.ts
- migrations: 20261227120033-issues-create-issues-labels.ts
- migrations: 20261227120034-issues-create-issues-sub-issues.ts
- migrations: 20261227120035-issues-create-issues-imports.ts
- migrations: 20261227120036-issues-create-issues-import-skips.ts
- migrations: 20261230120037-issues-create-issues-claims.ts
- tests: issues.no-github.spec.ts
- tests: repositories/tests/no-sql-now.spec.ts
- types: Engine
- types: Job
- types: JobFactory
- .circleci: release-kerghan-assets
- root: base_build
- root: kerghan_mysql
- root: kerghan_phpmyadmin
- root: scripts_tests_bash32
- root: scripts_tests
- root: ignored_matches
- resources: default
- vault: environment
- vault: tent
- types: JobLogger
- .circleci: coverage-final
- .circleci: upload_proxy_files
- root: base
- root: circleci
- verify_client_ip: probe
- vault: x-logging
- migrations: AuthAddUsersIsAdmin20260903120006
- migrations: AuthAddAuthorizeLockoutColumns20260909120009
- migrations: AuthAddRefreshTokensKeepSignedIn20261005120015
- migrations: AuthAddAuthorizationRequestsKeepSignedIn20261005120016
- migrations: AuthAddRefreshTokensSession20261005120017
- migrations: AuthAddRefreshTokensRevokedReason20261005120018
- root: proxy_tests
- root: standalone_tests
- scripts: bump_tent.sh
- scripts: warm_navi_cache.sh
- vault: mysql
- logs-collector: collect.sh
- types: WorkerFactory
- frontend: jasmine
- scripts: bump_version.sh
- scripts: wake_navi.sh
- scripts: check_backend.sh
- scripts: check_cache.sh
- scripts: check_frontend.sh
- scripts: check_infra.sh
- scripts: check_proxy.sh
- release_kerghan: entrypoint.sh
- release_assets: release_assets/install.sh

## God Nodes (most connected - your core abstractions)
1. `@nestjs/common` - 300 edges
2. `typeorm` - 201 edges
3. `Secret` - 165 edges
4. `react` - 145 edges
5. `LoggerService` - 141 edges
6. `User` - 135 edges
7. `Clock` - 120 edges
8. `GithubIssueRepo` - 83 edges
9. `AccessTokenPayload` - 81 edges
10. `Integration` - 81 edges

## Surprising Connections (you probably didn't know these)
- `AdminTestAppContext` --references--> `User`  [EXTRACTED]
  backend/src/auth/tests/support/admin-e2e.ts → backend/src/auth/entities/user.entity.ts
- `build()` --calls--> `buildAuthTestApp()`  [EXTRACTED]
  backend/src/auth/tests/auth.controller.session-gate.e2e-spec.ts → backend/src/auth/tests/support/build-auth-test-app.ts
- `InMemoryEntityManager` --references--> `Integration`  [EXTRACTED]
  backend/src/integrations/tests/support/in-memory-integrations.ts → backend/src/integrations/entities/integration.entity.ts
- `CachedToken` --references--> `Secret`  [EXTRACTED]
  backend/src/integrations/github-installation-token-cache.ts → backend/src/integrations/secret.ts
- `InFlightMint` --references--> `InstallationTokenMint`  [EXTRACTED]
  backend/src/integrations/github-installation-token-cache.ts → backend/src/integrations/github-repo-response.ts

## Import Cycles
- 2-file cycle: `backend/src/integrations/tests/support/github-builders.ts -> backend/src/integrations/tests/support/github-issue-builders.ts -> backend/src/integrations/tests/support/github-builders.ts`
- 2-file cycle: `backend/src/integrations/tests/support/github-builders.ts -> backend/src/integrations/tests/support/github-raw.ts -> backend/src/integrations/tests/support/github-builders.ts`
- 3-file cycle: `backend/src/integrations/tests/support/github-builders.ts -> backend/src/integrations/tests/support/github-issue-builders.ts -> backend/src/integrations/tests/support/github-raw.ts -> backend/src/integrations/tests/support/github-builders.ts`

## Communities (325 total, 87 thin omitted)

### Community 0 - "Repositories Listing"
Cohesion: 0.02
Nodes (132): ADD_WALK_MAX_CALLS, addCandidates(), AddWalkInput, AddWalkResult, Candidate, GetRepository, linkFor(), outcomeOf() (+124 more)

### Community 1 - "Issues Module Core"
Cohesion: 0.03
Nodes (101): Clock, SystemClock, SystemTimer, duplicateEntryIndex(), FixedWindowRateLimiter, RateLimitDecision, Window, BulkOutcome (+93 more)

### Community 2 - "Frontend API Client"
Cohesion: 0.04
Nodes (68): AccountsClient, AdminClient, ApiClient, buildApiError(), fallbackMessage(), handleUnauthorized(), parseBody(), parseJson() (+60 more)

### Community 3 - "Backend Test App Harnesses"
Cohesion: 0.03
Nodes (67): AppModule, buildJwtSignOptions(), DEFAULT_ACCESS_TOKEN_TTL_MS, AuthModule, DISABLED_DEFAULT_USER, InMemorySessionLookup, AdminGuard, readBooleanMetadata() (+59 more)

### Community 4 - "Integrations Encryption and Runner"
Cohesion: 0.03
Nodes (65): cliErrorMessage(), IntegrationsKeysModule, run(), isDuplicateEntry(), Integration, GithubAppCallResult, BAD_CREDENTIALS_REASONS, GithubAuthenticatedRunner (+57 more)

### Community 5 - "GitHub API Clients"
Cohesion: 0.04
Nodes (114): asObject(), GITHUB_ACCOUNT_LOGIN_PATTERN, GITHUB_INSTALLATIONS_MAX_BODY_BYTES, GITHUB_USER_INSTALLATIONS_URL, GithubAppInstallationResponse, GithubInstallationsPage, GithubInstallationTokenResponse, nextPageUrl() (+106 more)

### Community 6 - "Integrations GitHub Test Support"
Cohesion: 0.04
Nodes (86): input(), PRIVATE_REPO, PUBLIC_REPO, ref(), REPO, TOKEN, RESET_AT, minted() (+78 more)

### Community 7 - "Frontend Issue Spec Builders"
Cohesion: 0.06
Nodes (46): ApiError, IntegrationsClient, IssueImportClient, IssueParentsClient, collectionPath(), issuePath(), IssuesClient, pathId() (+38 more)

### Community 8 - "Frontend Projects List"
Cohesion: 0.04
Nodes (45): AwaitingApproval(), AwaitingApprovalGate(), AwaitingApprovalController, AwaitingApprovalHelper, buildFocusEffect(), useWindowFocusRecheck(), LoginModalFormsHelper, TITLES (+37 more)

### Community 9 - "Issue Sync"
Cohesion: 0.04
Nodes (47): isStorableLabel(), labelKey(), labelsByKey(), sameLabels(), IssueFailure, RenamedTo, storableLabels(), DependencySyncResult (+39 more)

### Community 10 - "Integrations Store and Module"
Cohesion: 0.04
Nodes (45): GithubAppCallbackDto, GithubAppSetupAction, SetupActionMatchesInstallationId, IsInstallationId(), GithubAppSelectDto, OAUTH_CODE_PATTERN, GithubAppStatePurpose, GithubAppStateStage (+37 more)

### Community 11 - "Workers and Logging"
Cohesion: 0.03
Nodes (41): LoggerService, ThrowawayConsumer, failure(), IssueReconcileQueue, EnqueueIssueSyncTrigger, IssueSyncQueue, IssuesSyncBootstrap, IssuesReconcileJob (+33 more)

### Community 12 - "OAuth App and Secrets"
Cohesion: 0.05
Nodes (54): GithubUserAnswer, GITHUB_MAX_BODY_BYTES, GithubClientError, GithubClientService, UNRECOGNIZED_OAUTH_ERROR, REDACTED, Secret, BINDING (+46 more)

### Community 13 - "Frontend Issue and App Pages"
Cohesion: 0.04
Nodes (43): DirtyFormGuardController, DirtyFormPrompt(), useAccountEditForm(), useDirtyFormGuard(), AppHelper, PAGES, INITIAL_FIELDS, MyAccount() (+35 more)

### Community 14 - "Issue Controllers and Auth Context"
Cohesion: 0.05
Nodes (22): AuthorizationRequestController, AuthorizeAuthorizationRequestDto, CreateAuthorizationRequestDto, PollAuthorizationRequestDto, SessionController, AccessTokenPayload, CacheClass, Never (+14 more)

### Community 15 - "Issues Canary DB Specs"
Cohesion: 0.04
Nodes (63): GithubCase, CANARY_ERROR_BODY, canaryAppKey(), GithubServices, SeedOptions, CLAIM_ISSUE_INDEX, CLAIM_UUID_INDEX, DEPENDENCY_PAIR_INDEX (+55 more)

### Community 16 - "Accounts and Admin"
Cohesion: 0.04
Nodes (27): AccountService, AdminController, AdminService, CANNOT_DENY_SELF_MESSAGE, USER_NOT_PENDING_MESSAGE, ACCOUNT_EDIT_FIELDS, ADMIN_EDIT_FIELDS, assertAnyFieldPresent() (+19 more)

### Community 17 - "Default User Bootstrap"
Cohesion: 0.05
Nodes (42): AdminPromotionService, MakeAdminModule, addRule(), AllowlistRule, buildAllowlist(), effectiveAllowlistEntries(), isInAllowlist(), LOOPBACK_ADDRESSES (+34 more)

### Community 18 - "Auth E2E Specs"
Cohesion: 0.07
Nodes (53): buildTestApp(), TestAppContext, useTestApp(), cookieShapes(), register(), build(), get(), INVALID_TOKEN (+45 more)

### Community 19 - "Issues DB Seeds and Harness"
Cohesion: 0.09
Nodes (47): IssuesEventsListener, IssuesService, ProjectsService, DUPLICATE, issueWithLabels(), seedLocal(), linked(), issueOn() (+39 more)

### Community 20 - "Frontend Issue Linking and Routes"
Cohesion: 0.04
Nodes (50): IssueStateBadge(), IssueLabels(), LABEL_STYLE, CREDENTIAL_REASON_SENTENCES, FAILURE_MESSAGES, FIX_LINK, fromUrl(), IssueNumberInput (+42 more)

### Community 21 - "GitHub Issue Writer and Fakes"
Cohesion: 0.06
Nodes (40): isAddressableLabel(), unusableResult(), AddLabelsResult, BlockedByResult, DependencyWriteResult, GithubIssueChanges, GithubIssueRepo, IssueProbeResult (+32 more)

### Community 22 - "Auth Controller and Cookies"
Cohesion: 0.05
Nodes (31): AuthController, ACCESS_TOKEN_COOKIE, clearSessionCookies(), clearSessionCookiesOnUnauthorized(), cookieSecure(), LOGGED_IN_COOKIE, readRefreshToken(), REFRESH_TOKEN_COOKIE (+23 more)

### Community 23 - "Project DTO Validation"
Cohesion: 0.05
Nodes (33): codePointLength(), MaxCodePoints(), MinCodePoints(), trimString(), Sample, CreateProjectDto, toCreateProjectInput(), EditProjectDto (+25 more)

### Community 24 - "GitHub App Installation"
Cohesion: 0.06
Nodes (54): githubRateLimited(), githubUnavailable(), classifyGithubUser(), fetchGithubUser(), GithubStatusAndRateLimit, isRateLimited(), RATE_LIMIT_STATUSES, retryAfterSecondsFor() (+46 more)

### Community 25 - "Device Authorization Requests"
Cohesion: 0.05
Nodes (29): AuthorizationRequestAbuseGuardService, AuthorizationRequestApprovalService, CreatedAuthorizationRequest, OpenAuthorizationRequest, PollResult, AuthorizationRequestService, guardedTransition(), AuthorizationRequest (+21 more)

### Community 26 - "Issue Links HTTP DB Specs"
Cohesion: 0.09
Nodes (37): USER_DELETED, UserDeletedEvent, ISSUES_PROVIDERS, ISSUES_RECONCILE_JOB, expectUntouched(), scriptedPullRequest(), FORBIDDEN_KEYS, gate() (+29 more)

### Community 27 - "Issue DTOs"
Cohesion: 0.04
Nodes (38): AttachIssueDto, toAttachIssueInput(), BulkIssueStateDto, MAX_BULK_ISSUE_IDS, NoCaseInsensitiveDuplicates(), toBulkIssueStateInput(), CreateIssueDto, toCreateIssueInput() (+30 more)

### Community 28 - "Dependencies and Sub-issues"
Cohesion: 0.04
Nodes (17): IssueDependenciesService, IssueDependencyCounts, issueDependencyAlreadyExists(), issueDependencyNotFound(), issueSelfDependency(), IssueLinkRelations, IssueParentRules, MAX_ANCESTORS (+9 more)

### Community 29 - "Parent and Dependency Sync"
Cohesion: 0.05
Nodes (21): CONSOLE_WRITERS, LEVEL_RANK, LogLevel, NewDependency, DependencyGithub, DependencySubject, failureReason(), IssueDependencySync (+13 more)

### Community 30 - "Issue Search and Dependencies API"
Cohesion: 0.05
Nodes (31): BlockedByAddDto, toBlockedByAddInput(), BlockedByRemoveDto, toBlockedByRemoveInput(), IssueDependenciesController, DependencyRow, entryOf(), IssueDependencyPresenter (+23 more)

### Community 31 - "Projects and Next Issue"
Cohesion: 0.05
Nodes (19): escapeLike(), IssuesProject, Room, IssueNextQuery, NextCriteria, IssueNextService, Selection, ProjectOpenIssueCounts (+11 more)

### Community 32 - "Issue Links Service"
Cohesion: 0.05
Nodes (34): GithubOpenIssue, differencesOf(), githubValues(), IssueValues, sameField(), SYNC_FIELDS, IssueImportPageWriter, ListedPage (+26 more)

### Community 33 - "Frontend Integration Panels"
Cohesion: 0.07
Nodes (32): CredentialFormHelper, IntegrationActionsHelper, renderButtons(), renderRenameForm(), HIGHLIGHT_REPLACE, RECONNECT_LABELS, renderReconnect(), renderReconnectButtons() (+24 more)

### Community 34 - "GitHub App Config and Specs"
Cohesion: 0.06
Nodes (37): GithubAppClientService, bootError(), build(), build(), METADATA, CANARY_USER_TOKEN, FAKE_APP_ID, buildGithubAppStrategy() (+29 more)

### Community 35 - "Issue Import"
Cohesion: 0.06
Nodes (25): AccountHandleService, ListingFailure, ListingVerdict, listingVerdict(), failed(), Guarded, ImportTarget, IssueImportGuards (+17 more)

### Community 36 - "Issue Response Mapping"
Cohesion: 0.05
Nodes (31): DependencyCounts, IssueLinkResponse, bulkStateResponse(), claimOf(), IssueDeleteResponse, issueDeleteResponse(), IssueFamily, IssueListingResponse (+23 more)

### Community 37 - "Sync Race and Restart Specs"
Cohesion: 0.10
Nodes (37): reconcileWith(), pendingEdge(), queuedRemoval(), LATER, Operation, PUT_AT, raceWorld(), reached() (+29 more)

### Community 38 - "Frontend Repositories Page"
Cohesion: 0.07
Nodes (38): noop(), INITIAL_QUERY, RepositoriesEmptyStateHelper, renderBody(), renderContent(), renderLoadError(), renderRows(), renderSyncIndicator() (+30 more)

### Community 39 - "Integration Type Strategy"
Cohesion: 0.06
Nodes (15): OauthAppCallbackDto, ParsedCredential, credentialLocked(), flowUnsupported(), limitReached(), IntegrationResponse, normalizeLabel(), connect() (+7 more)

### Community 40 - "validation: projects/securityStaticSpec.js"
Cohesion: 0.06
Nodes (29): ProjectsClient, IssueFormController, FormErrors, ProjectDetailsController, ProjectDetailsHelper, ProjectDetailsSection(), ProjectNewController, labelKey() (+21 more)

### Community 41 - "issues: projects-api.types.ts"
Cohesion: 0.08
Nodes (25): DANGLING, deleteResponse(), listingResponse(), ProjectDeleteResponse, ProjectListingResponse, ProjectRepositoryResponse, ProjectResponse, projectResponse() (+17 more)

### Community 42 - "root: Issue"
Cohesion: 0.05
Nodes (16): ISSUES_ENTITIES, IssueClaim, IssueDependency, Issue, BIGINT_TO_NUMBER, IssueGithubLink, IssueImportSkip, IssueLabel (+8 more)

### Community 43 - "modals: LinkPanelHelper.jsx"
Cohesion: 0.06
Nodes (30): ConfirmModal(), ConfirmModalController, ConfirmModalHelper, renderConfirm(), GithubLink(), ACTIONS, labelOf(), renderAttach() (+22 more)

### Community 44 - "support: user.entity.ts"
Cohesion: 0.10
Nodes (26): PasswordResetToken, PasswordResetService, RepoMock, repoMock(), AccountAbuseGuardDouble, AccountAuthServiceDouble, AccountTokenServiceDouble, accountUser() (+18 more)

### Community 45 - "claim: useRateLimitCountdown()"
Cohesion: 0.07
Nodes (25): IDLE, useRateLimitCountdown(), RateLimitCountdownController, IssueBody(), IssueBodyMarkdown, ClaimedBadge(), buildClaimEffect(), ClaimPanel() (+17 more)

### Community 46 - "picker: DescribedError()"
Cohesion: 0.06
Nodes (37): renderError(), renderAdd(), renderError(), renderList(), renderLists(), renderNotice(), renderRemove(), DependencyRow() (+29 more)

### Community 47 - "pat: pat.strategy.ts"
Cohesion: 0.08
Nodes (37): GithubUserResponse, STATUS_REASON_INSUFFICIENT_PERMISSIONS, expiresAtFor(), FakeLogger, buildPatStrategy(), CLASSIC, expectNoCanary(), FINE (+29 more)

### Community 48 - "issues: IssueResponse"
Cohesion: 0.08
Nodes (15): IssueLinksController, IssueResponse, isFresh(), IssueSyncTriggersService, FakeIssueLinksCall, FakeIssueLinksService, IssueLinksServiceSurface, AttachIssueInput (+7 more)

### Community 49 - "support: build-integrations-test-app.ts"
Cohesion: 0.12
Nodes (38): ExpectedErrorBody, expectErrorBody(), expectValidationErrorBody(), ALL_ROUTES, Method, UUID_ROUTES, CROSS_SITE, connect() (+30 more)

### Community 50 - "integrations: integrations-github.service.ts"
Cohesion: 0.07
Nodes (19): RepoPageResult, GithubStrategy, ISSUE_READ_PERMISSIONS, ISSUE_WRITE_PERMISSIONS, REPO_LISTING_PERMISSIONS, AnyRepoResult, Call, GithubRepoClientService (+11 more)

### Community 51 - "release: fail()"
Cohesion: 0.07
Nodes (48): argument_error(), parse_args(), args.sh script, usage(), bump_and_commit(), create_release_branch(), latest_version_tag(), next_release_version() (+40 more)

### Community 52 - "issues: issue-rate-limit-pauses.ts"
Cohesion: 0.06
Nodes (24): Scheduler, SchedulerHandle, SystemScheduler, byDue(), FakeScheduler, FakeTimer, IssueLinkPresenter, IssueLinkState (+16 more)

### Community 53 - "backend: backend/package.json"
Cohesion: 0.05
Nodes (53): author, description, devDependencies, eslint@^8.0.1, eslint-config-standard@^17.0.0, @eslint/js@^8.0.0, eslint-plugin-complexity@^1.0.2, eslint-plugin-jsdoc@^62.7.1 (+45 more)

### Community 54 - "root: NextIssueDto"
Cohesion: 0.06
Nodes (15): DEFAULT_LEASE_SECONDS, LeaseDto, MAX_LEASE_SECONDS, NextIssueDto, ReleaseClaimDto, toReleaseClaimInput(), RenewClaimDto, toRenewClaimInput() (+7 more)

### Community 55 - "integrations: IntegrationsController.js"
Cohesion: 0.08
Nodes (26): CLOSED_ADD_FORM, IntegrationsHelper, buildLoadEffect(), Cooldown, cooldownMessage(), IntegrationErrors, MESSAGES, GithubAppFlow (+18 more)

### Community 56 - "support: integrations-harness.ts"
Cohesion: 0.10
Nodes (28): CooldownClaim, LeakCheckedHarness, githubUserResponse(), compareRows(), createInMemoryIntegrationRepo(), assertUnique(), duplicateEntry(), InMemoryCredentialAbuseGuard (+20 more)

### Community 57 - "issues: IssueImportsService"
Cohesion: 0.08
Nodes (17): ImportState, IssueImport, IMPORT_LEASE_MS, ImportView, importView(), isRunning(), IssueImportsController, Claimed (+9 more)

### Community 58 - "proxy: .load()"
Cohesion: 0.09
Nodes (5): BackendDownTest, BackendHungTest, ProbeFallbackTest, BackendFailureTestCase, StubUpstreamServer

### Community 60 - "scripts: smoke_test.sh"
Cohesion: 0.12
Nodes (49): access_lines(), check_access_lines(), check_access_log_redaction(), check_env_image(), check_env_repo_digest(), check_error_lines(), check_error_log_redaction(), check_identity() (+41 more)

### Community 61 - "support: auth.service.ts"
Cohesion: 0.08
Nodes (24): compareOrDummy(), DUMMY_DIGEST, UserRegisteredEvent, activeSession, activeToken, AuthServiceHarness, AutoLoginDouble, buildAuthServiceHarness() (+16 more)

### Community 62 - "auth: token.service.ts"
Cohesion: 0.08
Nodes (13): HashedTokenBase, RefreshToken, RevokedReason, ActiveSession, SessionService, BuildAuthTestAppResult, buildTokenServiceHarness(), TokenServiceHarness (+5 more)

### Community 63 - "support: githubIssue()"
Cohesion: 0.07
Nodes (29): DependencyFailure, BODY, REPO, TOKEN, ListingShape, assertIssueOperation(), blockedByListing(), DependencyCase (+21 more)

### Community 64 - "show: ProjectPageHelperSpec.js"
Cohesion: 0.08
Nodes (20): GENERIC_IMPORT_FAILURE, IMPORT_FAILURE_MESSAGES, buildImportLoadEffect(), ProjectHeader(), ProjectHeaderHelper, renderImportOpen(), renderRepositoryActions(), IMPORT_POLL_MS (+12 more)

### Community 66 - "repositoryPicker: Projects.jsx"
Cohesion: 0.07
Nodes (20): ListQuery, MAX_SEARCH_LENGTH, ProjectDangerHelper, ProjectDangerZone(), ProjectDeleteController, LIST_PATH, SEARCH_DEBOUNCE_MS, ProjectsHandlers (+12 more)

### Community 67 - "helpers: IssuesHelperSpec.js"
Cohesion: 0.08
Nodes (24): buildNotice(), BulkSelectionController, IDLE_COUNTDOWN, INITIAL_BULK, buttonLabel(), IssuesBulkBarHelper, renderButton(), renderError() (+16 more)

### Community 68 - "repositories: repositories-response.ts"
Cohesion: 0.07
Nodes (24): LIST_FILTERS, ListRepositoriesDto, MAX_PER_PAGE, MAX_SEARCH_LENGTH, toListInput(), RepositoriesController, integrationSummary(), IntegrationSummaryResponse (+16 more)

### Community 69 - "repositories: RepositoriesController"
Cohesion: 0.08
Nodes (6): RepositoriesController, toTime(), ProjectShortcutStore, RefreshCountdown, POLL_INTERVAL_MS, RepositoriesPoller

### Community 70 - "tests: FakeClock"
Cohesion: 0.07
Nodes (25): FakeClock, GithubIssueListClientService, ISSUE_LIST_MAX_BYTES, GITHUB_REPO_LISTING_MAX_BODY_BYTES, GITHUB_REPO_MAX_BODY_BYTES, expectNoCredentialOffGithub(), REPO, TOKEN (+17 more)

### Community 71 - "edit: ProjectEditHelperSpec.js"
Cohesion: 0.09
Nodes (16): IssueLoadViewHelper, LoadErrorHelper, NotFoundHelper, ProjectLoadViewHelper, ProjectEditHelper, ProjectRepositoryController, ProjectRepositoryHelper, renderPicker() (+8 more)

### Community 72 - "frontend: frontend/package.json"
Cohesion: 0.06
Nodes (44): author, description, devDependencies, @babel/core@^7.28.5, babel-plugin-react-compiler@^1.0.0, @babel/preset-react@^7.28.5, c8@11.0.0, eslint@^9.39.1 (+36 more)

### Community 73 - "support: build-repositories-test-app.ts"
Cohesion: 0.08
Nodes (28): BuildAuthTestAppOptions, createInMemoryRepo(), FindOperatorLike, matchesCondition(), OPERATOR_MATCHERS, CROSS_SITE, MATRIX, MatrixRow (+20 more)

### Community 74 - "support: error-codes.ts"
Cohesion: 0.14
Nodes (28): CATEGORY_CODES, ErrorCodes, INTERNAL_ERROR_MESSAGE, selectionState(), expectNoCanaryLeak(), githubAppExchangeResponse(), installationsPage(), connect() (+20 more)

### Community 75 - "support: oauth-state.service.ts"
Cohesion: 0.08
Nodes (19): IntegrationOauthState, OauthStatePurpose, invalidRedirectState(), createInMemoryStateRepo(), InMemoryOauthStateRepo, matches(), matchesValue(), StateRow (+11 more)

### Community 76 - "support: import-fixture.ts"
Cohesion: 0.09
Nodes (20): build(), build(), parked(), seedMemory(), FakeProjectRepositories, ProjectRepositoriesSurface, buildImportWorld(), githubCalled() (+12 more)

### Community 77 - "migrations: idColumn()"
Cohesion: 0.10
Nodes (13): AuthCreateUsers20260824120001, AuthCreateRefreshTokens20260824120002, AuthCreateSessions20260824120003, AuthCreatePasswordResetTokens20260901120005, AuthCreateAccountEditLockouts20260914120010, IntegrationsCreateCredentialLockouts20261002120012, AuthDropSessions20261009120019, COLUMNS (+5 more)

### Community 78 - "auth: auth.module.ts"
Cohesion: 0.10
Nodes (7): AccountEditAbuseGuardService, AccountEditLockout, RepoMock, computeLockoutState(), getNumberConfig(), getPositiveIntConfig(), MailModule

### Community 80 - "integrations: github-app-repo-caller.ts"
Cohesion: 0.12
Nodes (18): GithubAppCallTarget, GithubAppRepoCaller, MintFailureCall, TokenCall, RepoFailure, InstallationPermissionSet, permissionKey(), CachedToken (+10 more)

### Community 81 - "issues: RepositoriesService"
Cohesion: 0.09
Nodes (14): GithubIssue, IssuesWriteCapability, IntegrationsGithubService, CandidateResolution, IssueCandidates, NoCandidateReason, orderByCapability(), WRITE_ORDER (+6 more)

### Community 82 - "middlewares: CanonicalHostHeaderMiddlewareTest"
Cohesion: 0.11
Nodes (4): CanonicalHostHeaderMiddleware, SetClientIpMiddleware, CanonicalHostHeaderMiddlewareTest, SetClientIpMiddlewareTest

### Community 84 - "support: fake-github-client.ts"
Cohesion: 0.12
Nodes (15): OauthCodeExchangeRequest, OauthTokenRevocationRequest, appInstallationResponse(), FAKE_INSTALLATION_ID, FakeAppInstallationAnswer, FakeExchangeAnswer, FakeGithubAnswer, FakeInstallationsAnswer (+7 more)

### Community 85 - "migrations: issues-migrations.db-spec.ts"
Cohesion: 0.08
Nodes (17): RepositoriesCreateRepositories20261113120022, RepositoriesCreateRepositoriesSyncStates20261113120025, COLUMNS, ISSUES_INDEXES, IssuesCreateIssues20261120120028, RepositoriesAddProvider20261124120031, getTestDataSource(), indexesOf() (+9 more)

### Community 86 - "integrations: integrations-key.ts"
Cohesion: 0.10
Nodes (26): assertNotReused(), buildIntegrationsKeys(), decodeStrictBase64(), INTEGRATIONS_KEY, INTEGRATIONS_KEY_BYTES, INTEGRATIONS_KEY_DEV_PLACEHOLDER, INTEGRATIONS_KEY_VAR, IntegrationsKey (+18 more)

### Community 87 - "races: sync-harness.ts"
Cohesion: 0.19
Nodes (16): githubRepo(), listingPage(), SyncRunner, ADDED, ALL, EMPTY, ADDED, ALL (+8 more)

### Community 88 - "support: issues-routes.access-matrix.e2e-spec.ts"
Cohesion: 0.09
Nodes (18): ProtectedTestController, PublicTestController, AdminOnly(), IS_ADMIN_ONLY_KEY, CROSS_SITE, RecordingFake, withIssueId, withProjectId (+10 more)

### Community 89 - "tests: cache-policy.interceptor.ts"
Cohesion: 0.09
Nodes (16): PUBLIC_MAX_AGE_SECONDS, SKIP_CACHE_HEADER, CACHE_CLASS_KEY, CACHE_CONTROL_BY_CLASS, CACHEABLE_METHODS, ClassConstructor, discoverControllers(), findControllerFiles() (+8 more)

### Community 90 - "db-tier: db-tier-options.ts"
Cohesion: 0.14
Nodes (20): UserRow, assertTestDatabase(), buildDbTierOptions(), loadMigrations(), MigrationClass, MIGRATIONS_DIR, resolveWorkerId(), TEST_DATABASE_SUFFIX (+12 more)

### Community 91 - "health: health.service.ts"
Cohesion: 0.10
Nodes (10): HealthController, CheckState, deriveStatus(), HealthService, LivenessResult, PACKAGE_JSON_PATH, ProbeStatus, ReadinessChecks (+2 more)

### Community 92 - "integrations: integration-credential-abuse-guard.service.ts"
Cohesion: 0.10
Nodes (11): IntegrationCredentialLockout, affectedRows(), DEFAULT_INTEGRATIONS_CREDENTIAL_LOCK_MS, DEFAULT_INTEGRATIONS_CREDENTIAL_MAX_ATTEMPTS, ENSURE_LOCKOUT_ROW_SQL, IntegrationCredentialAbuseGuardService, RELEASE_ATTEMPT_SQL, RESERVE_ATTEMPT_SQL (+3 more)

### Community 93 - "support: parent-sync-fixture.ts"
Cohesion: 0.13
Nodes (16): IssueSubIssue, remove(), unlink(), chain(), seedSubIssue(), NONE, OK, OTHER_GITHUB_ID (+8 more)

### Community 94 - "backend: compilerOptions"
Cohesion: 0.07
Nodes (27): exclude, extends, compilerOptions, allowSyntheticDefaultImports, baseUrl, declaration, emitDecoratorMetadata, esModuleInterop (+19 more)

### Community 95 - "support: ref_express"
Cohesion: 0.15
Nodes (16): AccountServiceMock, authResult(), AuthServiceMock, authServiceMock(), ConfigServiceMock, defaultConfigService(), requestWith(), ResponseMock (+8 more)

### Community 96 - "core: origin.guard.ts"
Cohesion: 0.12
Nodes (20): ALLOWED_PROTOCOLS, assertBareOrigin(), assertWildcardAllowed(), buildCorsOptions(), CorsConfig, originFromFrontendBaseUrl(), parseAllowedOrigins(), parseUrl() (+12 more)

### Community 97 - "integrations: github-issue-request.ts"
Cohesion: 0.14
Nodes (20): clientErrorReason(), GithubDependencyClientService, addBlockedByBody(), blockedByItemPath(), blockedByListPath(), blockedByPath(), allowlistedBody(), assertPositiveInteger() (+12 more)

### Community 98 - "scripts: bump_image.sh"
Cohesion: 0.19
Nodes (25): bump(), check(), check_pins_file(), commit_staged(), copy_files(), die(), drift(), inspect_manifest() (+17 more)

### Community 99 - "backend: dependencies"
Cohesion: 0.08
Nodes (25): dependencies, bcryptjs@^2.4.3, class-transformer@^0.5.1, class-validator@^0.14.1, cookie-parser@^1.4.7, deku-swarm@1.14.0, dotenv@^16.4.5, mysql2@^3.11.0 (+17 more)

### Community 100 - "auth: update-account.dto.ts"
Cohesion: 0.13
Nodes (9): EditableFields, AdminUpdateUserDto, normalizeHandleValue(), UserFieldChangesDto, GITHUB_HANDLE_FORMAT, GITHUB_HANDLE_MESSAGE, isValidGithubHandle(), normalizeGithubHandle() (+1 more)

### Community 101 - "tests: authorization-request.controller.e2e-test-support.ts"
Cohesion: 0.13
Nodes (14): ACCOUNT_CHANGE, CREDENTIALS, CROSS_SITE, SAME_ORIGIN, appWithFlag(), buildTestApp(), createAuthorizationRequest(), expectUniformCreateResponse() (+6 more)

### Community 102 - ".circleci: jobs"
Cohesion: 0.10
Nodes (25): machine, requires, steps, machine, steps, jobs, build-and-release, image_drift (+17 more)

### Community 103 - "dto: integration-label.ts"
Cohesion: 0.12
Nodes (12): CreateIntegrationDto, IsIntegrationLabel(), LABEL_MAX_LENGTH, LABEL_MIN_LENGTH, trimString(), isGiven(), RenameIntegrationDto, GITHUB_APP_MODES (+4 more)

### Community 104 - "support: github-app-e2e.ts"
Cohesion: 0.25
Nodes (19): ENABLED_ENV(), expectNoSecrets(), CALLBACK, CANARY_STATE, connect(), expectNoSecrets(), failuresOf(), INSTALL (+11 more)

### Community 105 - "support: mail-service-harness.ts"
Cohesion: 0.15
Nodes (13): MailConfig, logMailState(), SendEmailResult, disabledConfig, enabledConfig, EntryPoint, entryPoints, MailServiceMocks (+5 more)

### Community 106 - "oauth-app: oauth-app-config.ts"
Cohesion: 0.12
Nodes (19): bootError(), build(), ENABLED_ENV, authorizeUrl(), GITHUB_AUTHORIZE_URL, buildOauthAppConfig(), DisabledOauthAppConfig, OAUTH_APP_CALLBACK_PATH (+11 more)

### Community 107 - "bin: release_kerghan_standalone.sh"
Cohesion: 0.18
Nodes (23): build_push(), inspect(), login(), metadata_digest(), pinned_ref(), platform_digest(), promote(), read_digest() (+15 more)

### Community 108 - "helpers: AuthorizationRequestsHelper.jsx"
Cohesion: 0.16
Nodes (13): AuthorizationRequests(), buildLoadEffect(), INITIAL_REQUESTS, INITIAL_ROW_STATE, AuthorizationRequestsController, AuthorizationRequestsHelper, formatAge(), renderActions() (+5 more)

### Community 110 - "support: DomainHashTestRequest"
Cohesion: 0.13
Nodes (3): DomainHash, DomainHashTest, DomainHashTestRequest

### Community 111 - "mail: MailService"
Cohesion: 0.17
Nodes (3): PasswordRecoveryRequestedEvent, PasswordRecoveryRequestedListener, MailService

### Community 112 - "root: FakeIssueSubIssuesService"
Cohesion: 0.15
Nodes (7): ParentSetDto, toParentSetInput(), IssueSubIssuesController, FakeIssueSubIssuesService, ParentSetInput, ParentWriteResponse, SubIssuesResponse

### Community 113 - "mail: template-registry.ts"
Cohesion: 0.15
Nodes (15): escapeHtml(), HTML_ESCAPES, interpolate(), RenderedTemplate, renderTemplate(), buildTemplateRegistry(), RawTemplate, readTemplateDir() (+7 more)

### Community 114 - "tests: sync-sources.db-spec.ts"
Cohesion: 0.28
Nodes (16): ADDED, seedOldHandle(), ADDED, pagesOf(), reposOf(), seedPage(), sourcesOf(), statusesOf() (+8 more)

### Community 115 - "support: two-user-baseline.ts"
Cohesion: 0.12
Nodes (12): ROUTES, buildRepositoriesHttpDbHarness(), post(), until(), waitForCalls(), countUserRows(), IntegrationSeed, REPOSITORIES_TABLES (+4 more)

### Community 116 - "mail: mail.methods.ts"
Cohesion: 0.18
Nodes (12): PidgeyOptions, EmailMethod, EmailMethodMessage, EmailMethodResult, MailTransporter, NativeEmailMethod, createMailMethods(), createPidgeyClient() (+4 more)

### Community 119 - "root: repositories/entities/index.ts"
Cohesion: 0.10
Nodes (5): REPOSITORIES_ENTITIES, BIGINT_TO_NUMBER, RepositorySource, RepositorySourcePage, RepositorySourceStatus

### Community 121 - "scripts: render.sh"
Cohesion: 0.20
Nodes (18): check_deployment_status(), check_dockerfile_version(), checkLastVersion(), force_deploy(), run_deploy(), deploy.sh script, watch_deployment(), watch_last_deployment() (+10 more)

### Community 122 - "repositories: HandleReconciler"
Cohesion: 0.16
Nodes (5): HandleReconciler, Pruner, errorClass(), lockSyncState(), RepositoriesEventsListener

### Community 123 - "validation: fieldValidators.js"
Cohesion: 0.21
Nodes (13): EMAIL_PATTERN, GITHUB_HANDLE_PATTERN, isValidGithubHandle(), MIN_PASSWORD_LENGTH, validateEmail(), validatePasswordConfirmation(), validatePasswordLength(), validateRegistration() (+5 more)

### Community 124 - "helpers: LoginModalFormsHelper.jsx"
Cohesion: 0.13
Nodes (13): PASSWORD_FIELDS, PROFILE_FIELDS, FormFieldsHelper, DEVICE_PANEL_MESSAGES, FIELDS_BY_MODE, formatCountdown(), KEEP_SIGNED_IN_MODES, MODE_TABS (+5 more)

### Community 125 - "controllers: GithubHandleController.js"
Cohesion: 0.21
Nodes (9): FIELD_ERROR, GithubHandleController, INITIAL_STATE, LOAD_ERROR, REMOVED_MESSAGE, UPDATED_MESSAGE, buildLoadEffect(), GithubHandleSection() (+1 more)

### Community 126 - "body: IssueBodyMarkdown.jsx"
Cohesion: 0.11
Nodes (14): COMPONENTS, htmlToText(), InLinkContext, IssueBodyMarkdown(), PHRASING_PARENTS, REMARK_PLUGINS, dependencies, react@^19.2.0 (+6 more)

### Community 127 - "helpers: standalone/test/helpers/setup.bash"
Cohesion: 0.13
Nodes (9): setup.bash script, default_user_args(), hide_listener_tools(), hide_lsof(), hide_real_listener_tools(), log_args(), setup(), write_env_file() (+1 more)

### Community 129 - ".circleci: parameters"
Cohesion: 0.11
Nodes (19): enum, type, type, dir, image, script, step_name, suffix (+11 more)

### Community 131 - "middlewares: Tent\Models\Response"
Cohesion: 0.23
Nodes (3): SetResponseHeadersMiddleware, TestHeaderMiddleware, SetResponseHeadersMiddlewareTest

### Community 132 - "mail: mail.config.ts"
Cohesion: 0.24
Nodes (14): buildMailConfig(), buildNativeConfig(), buildPidgeyConfig(), collectInvalid(), collectMethodInvalid(), isKnownMethod(), isPositiveFinite(), parseOptionalNumber() (+6 more)

### Community 133 - "mail: mail.module.ts"
Cohesion: 0.16
Nodes (13): MODULE_DIR, PACKAGE_JSON_PATH, TEMPLATES_DIR, SendEmailParams, SendEmailTemplateParams, SendPlan, MAIL_CONFIG, MAIL_METHOD_NAMES (+5 more)

### Community 134 - "tests: repo-rows.ts"
Cohesion: 0.22
Nodes (12): ADDED, NEW, OLD, ADDED, ALL, seedStatuses(), ADDED, RepoSeed (+4 more)

### Community 135 - "scripts: verify_client_ip.sh"
Cohesion: 0.20
Nodes (15): cleanup(), default_lan_ip(), docker_kind(), docker_or(), fail(), host_addresses(), in_allowlist(), ipv4_to_int() (+7 more)

### Community 136 - ".circleci: run"
Cohesion: 0.13
Nodes (17): at, KERGHAN_REPO_ROOT, release, paths, root, docker, steps, steps (+9 more)

### Community 137 - "root: services"
Cohesion: 0.12
Nodes (16): env_file, image, links, command, environment, image, ports, volumes (+8 more)

### Community 138 - "oauth: GithubAppLanding.js"
Cohesion: 0.22
Nodes (8): createRedirectLanding(), classify(), GithubAppLanding, parseInstallation(), SETUP_ACTIONS, OauthAppLanding, LANDINGS, RedirectLandings

### Community 139 - "auth: make-admin.ts"
Cohesion: 0.28
Nodes (13): AdminPromotionResult, promote(), run(), error(), failureReport(), MAKE_ADMIN_USAGE, MakeAdminExitCode, MakeAdminReport (+5 more)

### Community 140 - "migrations: integrations-migrations.spec.ts"
Cohesion: 0.13
Nodes (7): COLUMNS, INTEGRATIONS_INDEXES, INTEGRATIONS_OWNER_FK, IntegrationsCreateIntegrations20261002120011, IntegrationsCreateOauthStates20261002120013, IntegrationsCreateGithubAppStates20261002120014, FakeQueryRunner

### Community 141 - "bin: release_kerghan_assets.sh"
Cohesion: 0.24
Nodes (15): check_pins(), check_stamp_lines(), check_stamped(), ensure_release(), highest_remote_tag(), mark_latest(), pinned_version(), read_digest() (+7 more)

### Community 142 - ".circleci: image"
Cohesion: 0.12
Nodes (16): docker, requires, steps, working_directory, image, copy_proxy_configuration, scripts_tests, upload_extension (+8 more)

### Community 143 - "routing: HashRouteResolver.js"
Cohesion: 0.20
Nodes (3): AppController, HashRouteResolver, ROUTES

### Community 144 - "polling: AuthorizationRequestPoller"
Cohesion: 0.24
Nodes (6): AuthorizationRequestPoller, buildPollTick(), dispatchPollResult(), handlePollError(), buildPoller(), buildTick()

### Community 146 - "standalone: standalone/install.sh"
Cohesion: 0.33
Nodes (14): check_dir(), check_docker(), check_os(), check_path(), ensure_vault(), error(), fetch_client(), hint() (+6 more)

### Community 147 - "helpers: install_setup.bash"
Cohesion: 0.14
Nodes (4): assert_no_install(), assert_staging_cleaned(), install_setup.bash script, stamped()

### Community 148 - "backend: scripts"
Cohesion: 0.13
Nodes (15): scripts, auth:make-admin, build, coverage, integrations:keys:reencrypt, integrations:keys:status, lint, lint_fix (+7 more)

### Community 149 - "tests: repositories-db-harness.ts"
Cohesion: 0.17
Nodes (6): REPOSITORIES_PROVIDERS, ADDED, NOW, buildRepositoriesDbHarness(), HARNESS_START, userWithRow()

### Community 150 - "root: context"
Cohesion: 0.15
Nodes (15): build, build, command, env_file, image, links, context, dockerfile (+7 more)

### Community 151 - "support: accountEditFormHelperExamples.js"
Cohesion: 0.34
Nodes (10): AccountEditFormHelper, LEADING_PASSWORD_FIELDS, MyAccountHelper, buildHandlers(), buildState(), ID_FIELDS, itBehavesLikeAnAccountEditFormHelper(), registerAlertExamples() (+2 more)

### Community 152 - "helpers: IntegrationsHelper.jsx"
Cohesion: 0.22
Nodes (12): ACCOUNT_TYPES, GithubAppSelection(), renderInstallation(), renderLimitNotice(), renderAddButton(), renderAddFlow(), renderAddSection(), renderBody() (+4 more)

### Community 155 - "root: .search()"
Cohesion: 0.14
Nodes (3): SearchIssuesDto, toSearchIssuesInput(), IssueSearchController

### Community 156 - "tests: ref_fs"
Cohesion: 0.26
Nodes (7): FORBIDDEN_TABLES, FORBIDDEN, WALL_CLOCK, FORBIDDEN, PROJECT_FILES, ISSUES_ROOT, moduleSources()

### Community 157 - "support: CapturingLauncher"
Cohesion: 0.21
Nodes (4): SyncTask, CapturingLauncher, FakeLogger, RepositoriesHttpDbHarness

### Community 158 - ".circleci: environment"
Cohesion: 0.14
Nodes (14): docker, command, environment, KERGHAN_MYSQL_ADMIN_PASSWORD, KERGHAN_MYSQL_ADMIN_USER, KERGHAN_MYSQL_HOST, KERGHAN_MYSQL_NAME, KERGHAN_MYSQL_PASSWORD (+6 more)

### Community 159 - "root: engines"
Cohesion: 0.14
Nodes (13): engines, eslint, eslint-8, eslint-9, lizard, markdownlint, pmd, exclude_paths (+5 more)

### Community 160 - "helpers: IntegrationsTableHelper.jsx"
Cohesion: 0.23
Nodes (11): renderAccountDetails(), renderExpiringSoon(), renderExpiry(), renderLastTested(), renderRow(), renderSharedLoginHint(), renderStatusDetail(), STATUS_BADGES (+3 more)

### Community 165 - "backend: frontend/eslint.config.mjs"
Cohesion: 0.19
Nodes (7): eslint-plugin-import@^2.26.0, eslint-plugin-sort-class-members@1.22.1, typescript-eslint@^8.15.0, codacyRuleStubs, eslint-plugin-import, eslint-plugin-sort-class-members, typescript-eslint

### Community 166 - ".circleci: yarn_project"
Cohesion: 0.15
Nodes (13): yarn_project, when, condition, steps, dir, filters, image, name (+5 more)

### Community 167 - "root: environment"
Cohesion: 0.22
Nodes (13): MYSQL_DATABASE, MYSQL_PASSWORD, MYSQL_ROOT_PASSWORD, MYSQL_USER, PMA_HOST, PMA_PORT, environment, container_name (+5 more)

### Community 168 - "sync: BoundedRereadController"
Cohesion: 0.31
Nodes (5): BoundedRereadController, hasChanged(), READ_OFFSETS, shouldReread(), time()

### Community 170 - "tests: lazy-module-loader.spec.ts"
Cohesion: 0.18
Nodes (4): LazyModuleLoaderService, HostModule, ThrowawayModule, ThrowawayService

### Community 171 - "support: http-exception-filter-harness.ts"
Cohesion: 0.36
Nodes (7): buildFilterHarness(), catchAndGetBody(), FakeResponse, fakeResponse(), FilterHarness, hostFor(), ISO_TIMESTAMP

### Community 173 - "helpers: SessionsHelper.jsx"
Cohesion: 0.30
Nodes (10): canRevokeOthers(), formatDateTime(), renderCurrentBadge(), renderError(), renderKeepSignedInBadge(), renderRevokeButton(), renderRevokeOthers(), renderRevokeOthersConfirmation() (+2 more)

### Community 176 - "tests: ref_path"
Cohesion: 0.40
Nodes (4): WRITER_INJECTORS, INTEGRATIONS_ROOT, sourcesUnder(), SRC_ROOT

### Community 177 - "tests: repositories.routes.canary.db-spec.ts"
Cohesion: 0.22
Nodes (9): ADD, ALLOWED_ERROR_MESSAGES, LEAK, leaky(), leakyRef(), OWNED_IDS, scriptSync(), SECRET_IV (+1 more)

### Community 178 - "bin: deploy_frontend.sh"
Cohesion: 0.42
Nodes (10): remote_temp_dir(), run_build(), run_copy_files(), run_generate_folder(), run_generate_ssh_key_file(), run_link(), run_release(), run_upload() (+2 more)

### Community 179 - "bin: image.sh"
Cohesion: 0.44
Nodes (10): base_pins_changed(), build(), build_args(), image_version(), pinned_image(), push(), setup_qemu(), image.sh script (+2 more)

### Community 180 - ".circleci: backend_db_tests"
Cohesion: 0.18
Nodes (11): filters, requires, steps, backend_db_tests, upload_fe_files, dir, image, setup_project (+3 more)

### Community 181 - ".circleci: tags"
Cohesion: 0.33
Nodes (11): filters, filters, branches, tags, filters, filters, filters, filters (+3 more)

### Community 182 - "js: main.jsx"
Cohesion: 0.24
Nodes (8): App(), container, createAppElement(), renderApplication(), bootstrap@^5.3.0, bootstrap-icons@^1.13.1, bootstrap, bootstrap-icons

### Community 183 - "link: useLinkClock.js"
Cohesion: 0.35
Nodes (4): LinkClockTicker, TICK_MS, buildLinkClockEffect(), useLinkClock()

### Community 184 - "navi: workers"
Cohesion: 0.18
Nodes (10): failure, threshold, include, web, port, workers, max-retries, quantity (+2 more)

### Community 187 - "backend: jest"
Cohesion: 0.27
Nodes (5): baseConfig, config, config, jest@^29.7.0, jest

### Community 188 - "db-tier: db-tier.ts"
Cohesion: 0.29
Nodes (8): destroyTestDataSource(), EntityClass, loadTableNames(), openEntityDataSource(), runTruncatedHooks(), truncateAll(), TruncatedHook, truncatedHooks

### Community 189 - "support: intruder-baseline.ts"
Cohesion: 0.24
Nodes (7): onTruncated(), Route, ROUTES, INTRUDER_COLUMNS, IntruderBaseline, seedIntruderEachTest(), Intruder

### Community 190 - "bin: release_kerghan.sh"
Cohesion: 0.38
Nodes (9): base_version(), login(), metadata_digest(), pinned_image(), release(), require_tag(), setup_builder(), release_kerghan.sh script (+1 more)

### Community 191 - ".circleci: steps"
Cohesion: 0.20
Nodes (10): commands, setup_project, keys, name, key, name, paths, steps (+2 more)

### Community 192 - "root: kerghan_app"
Cohesion: 0.20
Nodes (10): command, container_name, depends_on, env_file, environment, image, links, ports (+2 more)

### Community 193 - "helpers: CredentialFormHelper.jsx"
Cohesion: 0.24
Nodes (4): MODE_LABELS, renderGuidance(), renderNote(), renderRedirectSubmit()

### Community 196 - "support: jsx-loader.mjs"
Cohesion: 0.36
Nodes (6): FRONTEND_ROOT, IMAGE_EXTENSIONS, load(), loadJsx(), readSource(), shimImportMetaEnv()

### Community 200 - "migrations: 20260824120004-auth-seed-demo-user.ts"
Cohesion: 0.28
Nodes (3): AuthSeedDemoUser20260824120004, AuthPromoteDemoUserAdmin20260903120007, skipInProduction()

### Community 201 - "tests: issues/tests/eslint-boundary.spec.ts"
Cohesion: 0.22
Nodes (5): ALLOWED, BACKEND_ROOT, ESLINT_BIN, FORBIDDEN, LintMessage

### Community 202 - "types: deku-swarm.d.ts"
Cohesion: 0.22
Nodes (8): deku-swarm, EngineOptions, JobFactoryOptions, JobParams, JobRegistryOptions, Worker, WorkerFactoryOptions, WorkersRegistryOptions

### Community 204 - ".circleci: workflows"
Cohesion: 0.22
Nodes (9): jobs, when, equal, when, equal, not, workflows, image-drift (+1 more)

### Community 205 - "root: kerghan_db_tests"
Cohesion: 0.22
Nodes (9): command, container_name, depends_on, env_file, environment, image, links, volumes (+1 more)

### Community 207 - "helpers: completion.bash"
Cohesion: 0.31
Nodes (6): assert_no_reply(), assert_reply(), completion.bash script, _bracketed(), complete_line(), complete_words()

### Community 208 - "vault: services"
Cohesion: 0.22
Nodes (8): image, profiles, volumes, services, mysql-legacy, volumes, mysql84-data, mysql-data

### Community 209 - "backend: nest-cli.json"
Cohesion: 0.25
Nodes (7): collection, compilerOptions, assets, deleteOutDir, tsConfigPath, $schema, sourceRoot

### Community 210 - "events: race-actions.ts"
Cohesion: 0.36
Nodes (4): INTEGRATION_DELETED, IntegrationDeletedEvent, deleteIntegrationNow(), deleteUserNow()

### Community 212 - "tests: edge-cases.coverage.spec.ts"
Cohesion: 0.25
Nodes (7): ALLOWLIST, available, BACKEND_SOURCES, EDGE_CASES, FRONTEND_SPECS, REPOSITORY_ROOT, specFiles()

### Community 213 - "tests: repositories/tests/eslint-boundary.spec.ts"
Cohesion: 0.25
Nodes (5): ALLOWED, BACKEND_ROOT, ESLINT_BIN, FORBIDDEN, LintMessage

### Community 215 - "tests: fake-workers.service.spec.ts"
Cohesion: 0.32
Nodes (3): ChainJob, LoggingJob, RecordingJob

### Community 216 - "root: kerghan_prod_app"
Cohesion: 0.25
Nodes (8): container_name, depends_on, env_file, environment, image, links, ports, kerghan_prod_app

### Community 217 - "root: kerghan_proxy"
Cohesion: 0.25
Nodes (8): container_name, depends_on, env_file, image, links, ports, volumes, kerghan_proxy

### Community 218 - "helpers: release.bash"
Cohesion: 0.29
Nodes (3): release.bash script, setup(), write_repository()

### Community 219 - "vault: kerghan"
Cohesion: 0.25
Nodes (8): mysql, depends_on, environment, image, restart, condition, depends_on, kerghan

### Community 220 - "vault: options"
Cohesion: 0.43
Nodes (8): logging, driver, options, logging, logging, logging, logging, logging

### Community 221 - "backend: resolutions"
Cohesion: 0.29
Nodes (7): resolutions, body-parser, file-type, lodash, multer, qs, uuid

### Community 222 - "migrations: 20260903120008-auth-create-authorization-requests.ts"
Cohesion: 0.33
Nodes (4): AuthCreateAuthorizationRequests20260903120008, COLUMNS, createIndexes(), STATUS_ENUM

### Community 225 - ".circleci: proxy_extension_tests"
Cohesion: 0.29
Nodes (7): path, proxy_extension_tests, docker, filters, steps, working_directory, checkout

### Community 226 - ".circleci: release-image"
Cohesion: 0.29
Nodes (7): release-image, parameters, filters, machine, matrix, name, steps

### Community 227 - "root: standalone_tests_bash32"
Cohesion: 0.29
Nodes (7): KERGHAN_TEST_BASH32, standalone_tests_bash32, build, command, environment, image, volumes

### Community 228 - "root: kerghan_tests"
Cohesion: 0.29
Nodes (7): container_name, depends_on, env_file, image, links, volumes, kerghan_tests

### Community 229 - "frontend: c8"
Cohesion: 0.29
Nodes (7): c8, all, check-coverage, exclude, extension, include, reporter

### Community 230 - "frontend: scripts"
Cohesion: 0.29
Nodes (7): scripts, build, coverage, lint, lint_fix, server, test

### Community 231 - "helpers: release_standalone.bash"
Cohesion: 0.33
Nodes (3): release_standalone.bash script, images_lines(), setup()

### Community 233 - "vault: healthcheck"
Cohesion: 0.48
Nodes (7): interval, retries, start_period, test, timeout, healthcheck, healthcheck

### Community 234 - "vault: logs"
Cohesion: 0.29
Nodes (7): entrypoint, environment, image, init, restart, volumes, logs

### Community 235 - "vault: phpmyadmin"
Cohesion: 0.29
Nodes (7): environment, image, ports, profiles, restart, volumes, phpmyadmin

### Community 237 - "migrations: 20261113120023-repositories-create-repositories-sources.ts"
Cohesion: 0.33
Nodes (3): COLUMNS, REPOSITORIES_SOURCES_INDEXES, RepositoriesCreateRepositoriesSources20261113120023

### Community 238 - "migrations: 20261113120024-repositories-create-repositories-source-pages.ts"
Cohesion: 0.33
Nodes (3): COLUMNS, REPOSITORIES_SOURCE_PAGES_INDEXES, RepositoriesCreateRepositoriesSourcePages20261113120024

### Community 239 - "migrations: 20261113120026-repositories-create-repositories-source-statuses.ts"
Cohesion: 0.33
Nodes (3): COLUMNS, REPOSITORIES_SOURCE_STATUSES_INDEXES, RepositoriesCreateRepositoriesSourceStatuses20261113120026

### Community 240 - "migrations: 20261120120027-issues-create-issues-projects.ts"
Cohesion: 0.33
Nodes (3): COLUMNS, ISSUES_PROJECTS_INDEXES, IssuesCreateIssuesProjects20261120120027

### Community 241 - "migrations: 20261120120029-issues-create-issues-github-links.ts"
Cohesion: 0.33
Nodes (3): COLUMNS, ISSUES_GITHUB_LINKS_INDEXES, IssuesCreateIssuesGithubLinks20261120120029

### Community 242 - "migrations: 20261120120030-issues-create-issues-pending-writes.ts"
Cohesion: 0.33
Nodes (3): COLUMNS, ISSUES_PENDING_WRITES_INDEXES, IssuesCreateIssuesPendingWrites20261120120030

### Community 243 - "migrations: 20261124120032-issues-create-issues-dependencies.ts"
Cohesion: 0.33
Nodes (3): COLUMNS, ISSUES_DEPENDENCIES_INDEXES, IssuesCreateIssuesDependencies20261124120032

### Community 244 - "migrations: 20261227120033-issues-create-issues-labels.ts"
Cohesion: 0.33
Nodes (3): COLUMNS, ISSUES_LABELS_INDEXES, IssuesCreateIssuesLabels20261227120033

### Community 245 - "migrations: 20261227120034-issues-create-issues-sub-issues.ts"
Cohesion: 0.33
Nodes (3): COLUMNS, ISSUES_SUB_ISSUES_INDEXES, IssuesCreateIssuesSubIssues20261227120034

### Community 246 - "migrations: 20261227120035-issues-create-issues-imports.ts"
Cohesion: 0.33
Nodes (3): COLUMNS, ISSUES_IMPORTS_INDEXES, IssuesCreateIssuesImports20261227120035

### Community 247 - "migrations: 20261227120036-issues-create-issues-import-skips.ts"
Cohesion: 0.33
Nodes (3): COLUMNS, ISSUES_IMPORT_SKIPS_INDEXES, IssuesCreateIssuesImportSkips20261227120036

### Community 248 - "migrations: 20261230120037-issues-create-issues-claims.ts"
Cohesion: 0.33
Nodes (3): COLUMNS, ISSUES_CLAIMS_INDEXES, IssuesCreateIssuesClaims20261230120037

### Community 249 - "tests: issues.no-github.spec.ts"
Cohesion: 0.33
Nodes (5): FORBIDDEN, IMPORT_FILES, ISSUE_FILES, LINK_FILES, SYNC_FILES

### Community 250 - "tests: repositories/tests/no-sql-now.spec.ts"
Cohesion: 0.47
Nodes (4): FORBIDDEN, WALL_CLOCK, moduleSources(), REPOSITORIES_ROOT

### Community 254 - ".circleci: release-kerghan-assets"
Cohesion: 0.33
Nodes (6): GH_SHA256, GH_VERSION, release-kerghan-assets, docker, environment, requires

### Community 255 - "root: base_build"
Cohesion: 0.33
Nodes (6): command, env_file, image, links, volumes, base_build

### Community 256 - "root: kerghan_mysql"
Cohesion: 0.33
Nodes (6): container_name, env_file, image, ports, volumes, kerghan_mysql

### Community 257 - "root: kerghan_phpmyadmin"
Cohesion: 0.33
Nodes (6): container_name, depends_on, image, links, ports, kerghan_phpmyadmin

### Community 258 - "root: scripts_tests_bash32"
Cohesion: 0.33
Nodes (6): build, command, image, volumes, working_dir, scripts_tests_bash32

### Community 259 - "root: scripts_tests"
Cohesion: 0.33
Nodes (6): build, command, image, volumes, working_dir, scripts_tests

### Community 260 - "root: ignored_matches"
Cohesion: 0.33
Nodes (5): match, name, secret, ignored_matches, version

### Community 261 - "resources: default"
Cohesion: 0.33
Nodes (5): clients, default, base_url, timeout, namespace

### Community 262 - "vault: environment"
Cohesion: 0.53
Nodes (6): MYSQL_DATABASE, MYSQL_PASSWORD, MYSQL_ROOT_PASSWORD, MYSQL_USER, environment, environment

### Community 263 - "vault: tent"
Cohesion: 0.33
Nodes (6): tent, depends_on, image, ports, restart, volumes

### Community 265 - ".circleci: coverage-final"
Cohesion: 0.40
Nodes (5): docker, filters, requires, steps, coverage-final

### Community 266 - ".circleci: upload_proxy_files"
Cohesion: 0.40
Nodes (5): upload_proxy_files, docker, requires, steps, working_directory

### Community 267 - "root: base"
Cohesion: 0.40
Nodes (5): env_file, image, links, volumes, base

### Community 268 - "root: circleci"
Cohesion: 0.40
Nodes (5): entrypoint, image, volumes, working_dir, circleci

### Community 269 - "verify_client_ip: probe"
Cohesion: 0.40
Nodes (4): image, ports, services, probe

### Community 270 - "vault: x-logging"
Cohesion: 0.40
Nodes (5): max-file, max-size, x-logging, driver, options

### Community 277 - "root: proxy_tests"
Cohesion: 0.50
Nodes (4): command, image, volumes, proxy_tests

### Community 278 - "root: standalone_tests"
Cohesion: 0.50
Nodes (4): standalone_tests, command, image, volumes

### Community 279 - "scripts: bump_tent.sh"
Cohesion: 0.83
Nodes (3): format_error(), bump_tent.sh script, usage()

### Community 280 - "scripts: warm_navi_cache.sh"
Cohesion: 0.83
Nodes (3): push_config(), warm_navi_cache.sh script, start_engine()

### Community 281 - "vault: mysql"
Cohesion: 0.50
Nodes (4): image, restart, volumes, mysql

### Community 282 - "logs-collector: collect.sh"
Cohesion: 0.83
Nodes (3): follow(), collect.sh script, writer()

### Community 284 - "frontend: jasmine"
Cohesion: 0.67
Nodes (3): jasmine, spec_dir, spec_files

## Knowledge Gaps
- **4 isolated node(s):** `Public`, `UserScoped`, `Never`, `../tracked-repo/tracked-repo.module.js`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 2311 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **87 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@nestjs/common` connect `Issues Module Core` to `Repositories Listing`, `Backend Test App Harnesses`, `Integrations Encryption and Runner`, `GitHub API Clients`, `Issue Sync`, `Integrations Store and Module`, `Workers and Logging`, `OAuth App and Secrets`, `Issue Controllers and Auth Context`, `Accounts and Admin`, `Default User Bootstrap`, `Auth E2E Specs`, `Issues DB Seeds and Harness`, `GitHub Issue Writer and Fakes`, `Auth Controller and Cookies`, `Project DTO Validation`, `GitHub App Installation`, `Device Authorization Requests`, `Issue Links HTTP DB Specs`, `Dependencies and Sub-issues`, `Parent and Dependency Sync`, `Issue Search and Dependencies API`, `Issue Links Service`, `GitHub App Config and Specs`, `Issue Import`, `support: user.entity.ts`, `pat: pat.strategy.ts`, `support: build-integrations-test-app.ts`, `integrations: integrations-github.service.ts`, `issues: issue-rate-limit-pauses.ts`, `backend: backend/package.json`, `support: integrations-harness.ts`, `support: auth.service.ts`, `auth: token.service.ts`, `support: build-repositories-test-app.ts`, `support: error-codes.ts`, `support: oauth-state.service.ts`, `auth: auth.module.ts`, `integrations: github-app-repo-caller.ts`, `issues: RepositoriesService`, `integrations: integrations-key.ts`, `support: issues-routes.access-matrix.e2e-spec.ts`, `tests: cache-policy.interceptor.ts`, `health: health.service.ts`, `integrations: integration-credential-abuse-guard.service.ts`, `support: ref_express`, `core: origin.guard.ts`, `backend: dependencies`, `tests: authorization-request.controller.e2e-test-support.ts`, `mail: MailService`, `mail: mail.module.ts`, `tests: lazy-module-loader.spec.ts`, `support: http-exception-filter-harness.ts`?**
  _High betweenness centrality (0.197) - this node is a cross-community bridge._
- **What connects `Public`, `UserScoped`, `Never` to the rest of the system?**
  _4 weakly-connected nodes found - possible missing edges._
- **Should `Repositories Listing` be split into smaller, more focused modules?**
  _Cohesion score 0.01734421929861669 - nodes in this community are weakly interconnected._
- **Why does `typeorm` connect `Issues Module Core` to `Repositories Listing`, `Backend Test App Harnesses`, `Integrations Encryption and Runner`, `Integrations GitHub Test Support`, `Issue Sync`, `Integrations Store and Module`, `Workers and Logging`, `Issues Canary DB Specs`, `Accounts and Admin`, `Default User Bootstrap`, `Issues DB Seeds and Harness`, `Device Authorization Requests`, `Issue Links HTTP DB Specs`, `Dependencies and Sub-issues`, `Parent and Dependency Sync`, `Issue Search and Dependencies API`, `Issue Import`, `root: Issue`, `support: user.entity.ts`, `issues: issue-rate-limit-pauses.ts`, `backend: backend/package.json`, `support: integrations-harness.ts`, `issues: IssueImportsService`, `support: auth.service.ts`, `auth: token.service.ts`, `support: oauth-state.service.ts`, `migrations: idColumn()`, `auth: auth.module.ts`, `migrations: issues-migrations.db-spec.ts`, `db-tier: db-tier-options.ts`, `health: health.service.ts`, `integrations: integration-credential-abuse-guard.service.ts`, `support: parent-sync-fixture.ts`, `backend: dependencies`, `tests: sync-sources.db-spec.ts`, `support: two-user-baseline.ts`, `root: repositories/entities/index.ts`, `tests: repo-rows.ts`, `migrations: integrations-migrations.spec.ts`, `tests: repositories-db-harness.ts`, `tests: ref_fs`, `db-tier: db-tier.ts`, `support: intruder-baseline.ts`, `migrations: 20260824120004-auth-seed-demo-user.ts`, `migrations: 20260903120008-auth-create-authorization-requests.ts`, `migrations: auth-add-users-status-migration.spec.ts`, `migrations: AuthAddUsersGithubHandle20261110120021`, `migrations: 20261113120023-repositories-create-repositories-sources.ts`, `migrations: 20261113120024-repositories-create-repositories-source-pages.ts`, `migrations: 20261113120026-repositories-create-repositories-source-statuses.ts`, `migrations: 20261120120027-issues-create-issues-projects.ts`, `migrations: 20261120120029-issues-create-issues-github-links.ts`, `migrations: 20261120120030-issues-create-issues-pending-writes.ts`, `migrations: 20261124120032-issues-create-issues-dependencies.ts`, `migrations: 20261227120033-issues-create-issues-labels.ts`, `migrations: 20261227120034-issues-create-issues-sub-issues.ts`, `migrations: 20261227120035-issues-create-issues-imports.ts`, `migrations: 20261227120036-issues-create-issues-import-skips.ts`, `migrations: 20261230120037-issues-create-issues-claims.ts`, `migrations: AuthAddUsersIsAdmin20260903120006`, `migrations: AuthAddAuthorizeLockoutColumns20260909120009`, `migrations: AuthAddRefreshTokensKeepSignedIn20261005120015`, `migrations: AuthAddAuthorizationRequestsKeepSignedIn20261005120016`, `migrations: AuthAddRefreshTokensSession20261005120017`, `migrations: AuthAddRefreshTokensRevokedReason20261005120018`?**
  _High betweenness centrality (0.101) - this node is a cross-community bridge._
- **Should `Issues Module Core` be split into smaller, more focused modules?**
  _Cohesion score 0.03051249135973141 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Frontend Projects List` to `Frontend API Client`, `Frontend Issue Spec Builders`, `Frontend Issue and App Pages`, `Frontend Issue Linking and Routes`, `Frontend Integration Panels`, `Frontend Repositories Page`, `validation: projects/securityStaticSpec.js`, `modals: LinkPanelHelper.jsx`, `claim: useRateLimitCountdown()`, `picker: DescribedError()`, `integrations: IntegrationsController.js`, `show: ProjectPageHelperSpec.js`, `repositoryPicker: Projects.jsx`, `helpers: IssuesHelperSpec.js`, `edit: ProjectEditHelperSpec.js`, `frontend: frontend/package.json`, `helpers: AuthorizationRequestsHelper.jsx`, `controllers: GithubHandleController.js`, `body: IssueBodyMarkdown.jsx`, `js: main.jsx`, `link: useLinkClock.js`?**
  _High betweenness centrality (0.049) - this node is a cross-community bridge._
- **Should `Frontend API Client` be split into smaller, more focused modules?**
  _Cohesion score 0.036793882115287495 - nodes in this community are weakly interconnected._
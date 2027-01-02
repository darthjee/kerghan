import { Module, type Provider } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ISSUES_ENTITIES } from './entities/index.js';
import { IssueBulkState } from './issue-bulk-state.js';
import { IssueCandidates } from './issue-candidates.js';
import { IssueClaimStore } from './issue-claim-store.js';
import { IssueClaimsController } from './issue-claims.controller.js';
import { IssueClaimsService } from './issue-claims.service.js';
import { IssueDependenciesController } from './issue-dependencies.controller.js';
import { IssueDependenciesService } from './issue-dependencies.service.js';
import { IssueDependencyCounts } from './issue-dependency-counts.js';
import { IssueDependencyPresenter } from './issue-dependency-presenter.js';
import { IssueDependencyRemovalQueue } from './issue-dependency-removal-queue.js';
import { IssueDependencyStore } from './issue-dependency-store.js';
import { IssueDependencySyncStore } from './issue-dependency-sync-store.js';
import { IssueDependencySync } from './issue-dependency-sync.js';
import { IssueEditRateLimiter } from './issue-edit-rate-limiter.js';
import { IssueGithubReader } from './issue-github-reader.js';
import { IssueImportGuards } from './issue-import-guards.js';
import { IssueImportPageWriter } from './issue-import-page-writer.js';
import { IssueImportRunner } from './issue-import-runner.js';
import { IssueImportSkipStore } from './issue-import-skip-store.js';
import { IssueImportStore } from './issue-import-store.js';
import { IssueImportWalk } from './issue-import-walk.js';
import { IssueImportsController } from './issue-imports.controller.js';
import { IssueImportsService } from './issue-imports.service.js';
import { IssueLabelStore } from './issue-label-store.js';
import { IssueLinkPresenter } from './issue-link-presenter.js';
import { IssueLinkRateLimiter } from './issue-link-rate-limiter.js';
import { IssueLinkRelations } from './issue-link-relations.js';
import { IssueLinkStore } from './issue-link-store.js';
import { IssueLinkWriter } from './issue-link-writer.js';
import { IssueLinksController } from './issue-links.controller.js';
import { IssueLinksService } from './issue-links.service.js';
import { IssueMarkers } from './issue-markers.js';
import { IssueNextQuery } from './issue-next-query.js';
import { IssueNextRateLimiter } from './issue-next-rate-limiter.js';
import { IssueNextController } from './issue-next.controller.js';
import { IssueNextService } from './issue-next.service.js';
import { IssueParentPairs } from './issue-parent-pairs.js';
import { IssueParentPull } from './issue-parent-pull.js';
import { IssueParentRemovalQueue } from './issue-parent-removal-queue.js';
import { IssueParentRules } from './issue-parent-rules.js';
import { IssueParentSync } from './issue-parent-sync.js';
import { IssuePresenter } from './issue-presenter.js';
import { IssueQueueCleanup } from './issue-queue-cleanup.js';
import { IssueQueueEntriesController } from './issue-queue-entries.controller.js';
import { IssueQueueEntriesService } from './issue-queue-entries.service.js';
import { IssueQueueEntryPresenter } from './issue-queue-entry-presenter.js';
import { IssueQueueEntryStore } from './issue-queue-entry-store.js';
import { IssueQueueReadStore } from './issue-queue-read-store.js';
import { IssueQueueStore } from './issue-queue-store.js';
import { IssueQueueWriter } from './issue-queue-writer.js';
import { IssueQueuesController } from './issue-queues.controller.js';
import { IssueQueuesService } from './issue-queues.service.js';
import { IssueRateLimitPauses } from './issue-rate-limit-pauses.js';
import { IssueRateLimitWaits } from './issue-rate-limit-waits.js';
import { IssueReconcileQueue } from './issue-reconcile-queue.js';
import { IssueRepositoryOwners } from './issue-repository-owners.js';
import { IssueSearchStore } from './issue-search-store.js';
import { IssueSearchController } from './issue-search.controller.js';
import { IssueSearchService } from './issue-search.service.js';
import { IssueStore } from './issue-store.js';
import { IssueSubIssuePresenter } from './issue-sub-issue-presenter.js';
import { IssueSubIssueStore } from './issue-sub-issue-store.js';
import { IssueSubIssueSyncStore } from './issue-sub-issue-sync-store.js';
import { IssueSubIssuesController } from './issue-sub-issues.controller.js';
import { IssueSubIssuesService } from './issue-sub-issues.service.js';
import { IssueSyncCommit } from './issue-sync-commit.js';
import { EnqueueIssueSyncTrigger } from './issue-sync-enqueuer.js';
import { IssueSyncGithub } from './issue-sync-github.js';
import { IssueSyncPush } from './issue-sync-push.js';
import { IssueSyncQueue } from './issue-sync-queue.js';
import { IssueSyncReader } from './issue-sync-reader.js';
import { IssueSyncStatus } from './issue-sync-status.js';
import { IssueSyncTrigger } from './issue-sync-trigger.js';
import { IssueSyncTriggersService } from './issue-sync-triggers.service.js';
import { IssuesAccess } from './issues-access.js';
import { IssuesConfig } from './issues-config.js';
import { IssuesEventsListener } from './issues-events.listener.js';
import { IssuesImportBootstrap } from './issues-import.bootstrap.js';
import { IssuesSyncBootstrap } from './issues-sync.bootstrap.js';
import { IssuesSyncService } from './issues-sync.service.js';
import { IssuesController } from './issues.controller.js';
import { IssuesService } from './issues.service.js';
import { ProjectOpenIssueCounts } from './open-issue-count.query.js';
import { ProjectCreator } from './project-creator.js';
import { ProjectLinks } from './project-links.js';
import { ProjectRepositoryChanger } from './project-repository-changer.js';
import { ProjectStore } from './project-store.js';
import { ProjectsController } from './projects.controller.js';
import { ProjectsService } from './projects.service.js';
import { AuthModule } from '../auth/auth.module.js';
import { Clock, SystemClock } from '../core/clock.js';
import { Scheduler, SystemScheduler } from '../core/scheduler.js';
import { IntegrationsModule } from '../integrations/integrations-github.public.js';
import { RepositoriesModule } from '../repositories/repositories.module.js';
import { WorkersModule } from '../workers/workers.module.js';

/**
 * The Issues module's own providers (everything but the injected `Clock` and `Scheduler` and the cross-module
 * services), shared with the DB-tier harness so specs wire the same graph.
 */
export const ISSUES_PROVIDERS: Provider[] = [
  IssuesConfig,
  IssuesAccess,
  IssuesEventsListener,
  IssueEditRateLimiter,
  IssueLinkRateLimiter,
  IssueLinkRelations,
  IssueParentRemovalQueue,
  IssueRepositoryOwners,
  IssueSubIssueStore,
  IssueSubIssuePresenter,
  IssueSubIssuesService,
  IssueParentRules,
  IssueParentPairs,
  IssueParentPull,
  IssueParentSync,
  IssueSubIssueSyncStore,
  IssueCandidates,
  IssueClaimStore,
  IssueClaimsService,
  IssueNextQuery,
  IssueNextRateLimiter,
  IssueNextService,
  IssueQueueCleanup,
  IssueQueueEntryStore,
  IssueQueueStore,
  IssueQueueWriter,
  IssueQueueReadStore,
  IssueQueueEntryPresenter,
  IssueQueuesService,
  IssueQueueEntriesService,
  IssueDependenciesService,
  IssueDependencyCounts,
  IssueDependencyPresenter,
  IssueDependencyRemovalQueue,
  IssueDependencyStore,
  IssueDependencySync,
  IssueSyncStatus,
  IssueDependencySyncStore,
  IssueGithubReader,
  IssueImportStore,
  IssueImportSkipStore,
  IssueImportGuards,
  IssueImportPageWriter,
  IssueImportWalk,
  IssueImportRunner,
  IssuesImportBootstrap,
  IssueImportsService,
  IssueLabelStore,
  IssueLinkStore,
  IssueLinkWriter,
  IssueLinksService,
  IssueLinkPresenter,
  IssueRateLimitPauses,
  { provide: IssueRateLimitWaits, useExisting: IssueRateLimitPauses },
  IssueSyncQueue,
  { provide: IssueReconcileQueue, useExisting: IssueSyncQueue },
  IssueBulkState,
  IssueMarkers,
  IssuePresenter,
  IssueStore,
  IssueSearchStore,
  IssueSearchService,
  IssueSyncReader,
  IssueSyncCommit,
  IssueSyncGithub,
  IssueSyncPush,
  IssuesSyncService,
  IssuesSyncBootstrap,
  IssueSyncTriggersService,
  IssuesService,
  { provide: IssueSyncTrigger, useClass: EnqueueIssueSyncTrigger },
  ProjectOpenIssueCounts,
  ProjectCreator,
  ProjectLinks,
  ProjectRepositoryChanger,
  ProjectStore,
  ProjectsService,
];

/**
 * The Issues module — always-on (imported directly into `AppModule`, so its `user.deleted`
 * listener exists at boot): projects and the Kerghan issues that belong to them, each issue
 * optionally linked to one GitHub issue (see `docs/agents/modules/issues.md`). Owns tables
 * `issues_projects`, `issues`, `issues_github_links`, `issues_pending_writes`,
 * `issues_dependencies`, `issues_labels`, `issues_sub_issues`, `issues_imports`,
 * `issues_import_skips`, `issues_claims`, `issues_queues` and `issues_queue_entries`; every `*_id` is a logical FK only. Its controllers are
 * `ProjectsController` (the Projects API), `IssuesController` (the Issues API),
 * `IssueLinksController` (the GitHub link and sync-trigger routes),
 * `IssueImportsController` (the bulk import routes),
 * `IssueDependenciesController` (the "blocked by" dependency routes), `IssueSubIssuesController`
 * (the parent/sub-issue routes), `IssueSearchController`
 * (the cross-project title search), `IssueNextController` (the next workable issue),
 * `IssueClaimsController` (claim release and renewal), `IssueQueuesController` (the queue routes) and
 * `IssueQueueEntriesController` (their entries). It reads Auth through
 * `AccountHandleService` and Repositories through the exported `RepositoriesService`.
 * The only Issues code that calls GitHub is the link creation read (`IssueLinksController`, through
 * the exported, `GET`-only `IntegrationsGithubService`) and the two-way sync (`IssuesSyncService`,
 * the `issues.reconcile` job): it reads with the same service, and is the only injector of the
 * exported issue writer of Integrations, which sends the one `PATCH` of a diff. The job is
 * registered on `WorkersService` by `IssuesSyncBootstrap`, which also re-enqueues every pending
 * marker at boot; triggers T1 (an edit), T2 to T4 (the refresh and retry routes) and the rate-limit
 * timers enqueue through the per-link dedupe (`IssueSyncQueue`). The bulk import of open GitHub
 * issues is the second job, `issues.import` (`IssueImportRunner`, registered by
 * `IssuesImportBootstrap`). In-memory state (the queue, the
 * rate-limit pauses and waiting sets) is per process and lost on restart.
 */
@Module({
  imports: [TypeOrmModule.forFeature(ISSUES_ENTITIES), AuthModule, RepositoriesModule, IntegrationsModule, WorkersModule],
  providers: [
    ...ISSUES_PROVIDERS,
    { provide: Clock, useClass: SystemClock },
    { provide: Scheduler, useClass: SystemScheduler },
  ],
  controllers: [
    ProjectsController, IssuesController,
    IssueLinksController,
    IssueImportsController,
    IssueDependenciesController,
    IssueSubIssuesController,
    IssueSearchController,
    IssueNextController,
    IssueClaimsController,
    IssueQueuesController,
    IssueQueueEntriesController,
  ],
  exports: [IssuesAccess],
})
// NestJS module classes are intentionally empty; all behavior lives in @Module().
// eslint-disable-next-line @typescript-eslint/no-extraneous-class
export class IssuesModule {}

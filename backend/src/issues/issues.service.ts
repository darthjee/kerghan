import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import type { Issue } from './entities/issue.entity.js';
import { IssueBulkState } from './issue-bulk-state.js';
import { changesOf } from './issue-changes.js';
import { IssueClaimStore } from './issue-claim-store.js';
import { IssueDependencyStore } from './issue-dependency-store.js';
import { IssueEditRateLimiter } from './issue-edit-rate-limiter.js';
import { issueEditRateLimited, issueLinked, issuesLimitReached } from './issue-http-errors.js';
import { IssueLabelStore } from './issue-label-store.js';
import { IssueMarkers } from './issue-markers.js';
import { IssuePresenter } from './issue-presenter.js';
import { IssueQueueCleanup } from './issue-queue-cleanup.js';
import {
  issueDeleteResponse,
  type IssueDeleteResponse,
  type IssueListingResponse,
  type IssueResponse,
} from './issue-response.js';
import { IssueStore } from './issue-store.js';
import { IssueSubIssueStore } from './issue-sub-issue-store.js';
import { IssueSyncTrigger } from './issue-sync-trigger.js';
import { IssuesAccess } from './issues-access.js';
import { IssuesConfig } from './issues-config.js';
import { stampOf } from './timestamps.js';
import { Clock } from '../core/clock.js';
import { LoggerService } from '../core/logger.service.js';
import type {
  BulkIssueStateInput,
  BulkIssueStateResponse,
  CreateIssueInput,
  EditIssueInput,
  ListIssuesInput,
} from './types/issues-api.types.js';

/** What the edit transaction hands back: the stored issue and the link whose marker was bumped. */
interface EditOutcome {
  issue: Issue;
  linkId: number | null;
}

/**
 * The Issues business logic (`docs/agents/backend/routes/issues/issues.md`): the one surface of the
 * issues controller, with typed inputs and the wire shapes as outputs. Every method starts from
 * `IssuesAccess` (the project first, then the issue inside it). It has no GitHub dependency and
 * enqueues nothing itself, only through the `IssueSyncTrigger` port.
 */
@Injectable()
export class IssuesService {
  /**
   * @param {IssuesAccess} access - The single "this user's live project, or 404" check.
   * @param {IssueStore} store - The `issues` reads and writes.
   * @param {IssueMarkers} markers - The marker upsert and the link check.
   * @param {IssuePresenter} presenter - Builds the issue objects of the responses.
   * @param {IssueEditRateLimiter} limiter - The per-user edit window.
   * @param {IssueSyncTrigger} syncTrigger - The after-commit hook of edits that bumped a marker.
   * @param {IssuesConfig} config - Supplies `maxIssuesPerProject`.
   * @param {DataSource} dataSource - Opens the transactions.
   * @param {Clock} clock - The time source of `created_at` and `updated_at`.
   * @param {LoggerService} logger - Safe-field logs only (link ids, never content).
   * @param {IssueBulkState} bulk - The bulk close/reopen flow.
   * @param {IssueDependencyStore} dependencies - The issue-delete cascade of `issues_dependencies`.
   * @param {IssueLabelStore} labels - The issue's labels.
   * @param {IssueSubIssueStore} subIssues - The issue-delete cascade of `issues_sub_issues`.
   * @param {IssueClaimStore} claims - The issue-delete cascade of `issues_claims`.
   * @param {IssueQueueCleanup} queues - The issue-delete cascade of the queue entries.
   */
  constructor(
    private readonly access: IssuesAccess,
    private readonly store: IssueStore,
    private readonly markers: IssueMarkers,
    private readonly presenter: IssuePresenter,
    private readonly limiter: IssueEditRateLimiter,
    private readonly syncTrigger: IssueSyncTrigger,
    private readonly config: IssuesConfig,
    private readonly dataSource: DataSource,
    private readonly clock: Clock,
    private readonly logger: LoggerService,
    private readonly bulk: IssueBulkState,
    private readonly dependencies: IssueDependencyStore,
    private readonly labels: IssueLabelStore,
    private readonly subIssues: IssueSubIssueStore,
    private readonly claims: IssueClaimStore,
    private readonly queues: IssueQueueCleanup,
  ) {}

  /**
   * One page of the project's issues, newest first, without bodies. Makes no write and enqueues
   * nothing; the link objects are loaded once for the whole page.
   * @param {number} userId - The session's user.
   * @param {string} projectUuid - The project's public id.
   * @param {ListIssuesInput} input - The validated page, page size, state filter and search.
   * @returns {Promise<IssueListingResponse>} `{ issues, pagination }`; a page past the end is empty.
   * @throws {NotFoundException} `NOT_FOUND` when no live project of this user has that uuid.
   */
  async list(userId: number, projectUuid: string, input: ListIssuesInput): Promise<IssueListingResponse> {
    const project = await this.access.findLiveProject(userId, projectUuid);
    const { issues, total } = await this.store.page(project.id, input);

    return this.presenter.listing(issues, {
      page: input.page,
      perPage: input.perPage,
      total,
      totalPages: Math.ceil(total / input.perPage),
    });
  }

  /**
   * Creates an unlinked issue in one transaction under the project row lock, which serializes
   * creations so the cap cannot be overrun. Nothing is enqueued.
   * @param {number} userId - The session's user.
   * @param {string} projectUuid - The project's public id.
   * @param {CreateIssueInput} input - The validated input (`body` already normalized).
   * @returns {Promise<IssueResponse>} The new issue object.
   * @throws {NotFoundException} `NOT_FOUND` when no live project of this user has that uuid.
   * @throws {ConflictException} `ISSUES_LIMIT_REACHED` when the project is at the cap.
   */
  async create(userId: number, projectUuid: string, input: CreateIssueInput): Promise<IssueResponse> {
    const issue = await this.dataSource.transaction(async (manager) => {
      const project = await this.access.findLiveProject(userId, projectUuid, manager, { lock: true });

      if (await this.store.countInProject(manager, project.id) >= this.config.maxIssuesPerProject) {
        throw issuesLimitReached();
      }

      const created = await this.store.insert(manager, {
        uuid: randomUUID(),
        projectId: project.id,
        title: input.title,
        body: input.body,
        state: input.state,
        createdAt: stampOf(this.clock),
        updatedAt: this.clock.now(),
      });

      await this.labels.replace(manager, created.id, input.labels ?? [], stampOf(this.clock));

      return created;
    });

    return this.presenter.present(issue);
  }

  /**
   * One issue of the project, with its body and link.
   * @param {number} userId - The session's user.
   * @param {string} projectUuid - The project's public id.
   * @param {string} issueUuid - The issue's public id.
   * @returns {Promise<IssueResponse>} The issue object.
   * @throws {NotFoundException} `NOT_FOUND` for a missing project, or an issue that is missing or in another project.
   */
  async show(userId: number, projectUuid: string, issueUuid: string): Promise<IssueResponse> {
    const project = await this.access.findLiveProject(userId, projectUuid);

    return this.presenter.present(await this.access.findIssueInProject(project, issueUuid));
  }

  /**
   * Edits title, body, state and/or labels. The rate limit comes first, before any lookup, and a refused
   * call consumes nothing. The transaction reads committed rows (the label set must be the one
   * under the issue lock) and takes no project lock: it locks the issue, then its
   * link, then the marker. An empty body, or values equal to the stored ones, writes nothing,
   * bumps no marker and leaves `updated_at` alone. When the edit bumped a marker, the sync
   * trigger runs after the commit and can never fail the request.
   * @param {number} userId - The session's user.
   * @param {string} projectUuid - The project's public id.
   * @param {string} issueUuid - The issue's public id.
   * @param {EditIssueInput} input - The validated input (`body` already normalized).
   * @returns {Promise<IssueResponse>} The issue object, as stored after the edit.
   * @throws {HttpException} `ISSUE_EDIT_RATE_LIMITED` (429) when the user's window is full.
   * @throws {NotFoundException} `NOT_FOUND` for a missing project, or an issue that is missing or in another project.
   */
  async edit(userId: number, projectUuid: string, issueUuid: string, input: EditIssueInput): Promise<IssueResponse> {
    const decision = this.limiter.consume(userId, 1);

    if (!decision.allowed) throw issueEditRateLimited(Math.ceil(decision.retryAfterMs / 1000));

    const { issue, linkId } = await this.dataSource.transaction(
      'READ COMMITTED',
      (manager) => this.#editIn(manager, userId, projectUuid, issueUuid, input),
    );

    if (linkId !== null) this.#afterCommit(linkId);

    return this.presenter.present(issue);
  }

  /**
   * Closes or reopens many issues of the project at once (`docs/agents/backend/routes/issues/issues.md#bulk-close-and-reopen`),
   * delegating to `IssueBulkState`: per-issue outcomes, one transaction, and one T1 per changed
   * syncing link after the commit.
   * @param {number} userId - The session's user.
   * @param {string} projectUuid - The project's public id.
   * @param {BulkIssueStateInput} input - The validated, lowercased ids and the target state.
   * @returns {Promise<BulkIssueStateResponse>} `{ state, changed, unchanged, notFound }`.
   * @throws {HttpException} `ISSUE_EDIT_RATE_LIMITED` (429) when the user's window cannot take the weight.
   * @throws {NotFoundException} `NOT_FOUND` for a missing, foreign or deleted project.
   */
  bulkState(userId: number, projectUuid: string, input: BulkIssueStateInput): Promise<BulkIssueStateResponse> {
    return this.bulk.run(userId, projectUuid, input);
  }

  /**
   * Deletes an unlinked issue in one `READ COMMITTED` transaction (project row lock first, then the
   * issue, then the link check), leaving every queue that held it dense. Never touches GitHub; a repeat answers `404`.
   * @param {number} userId - The session's user.
   * @param {string} projectUuid - The project's public id.
   * @param {string} issueUuid - The issue's public id.
   * @returns {Promise<IssueDeleteResponse>} `{}`.
   * @throws {NotFoundException} `NOT_FOUND` for a missing project, or an issue that is missing or in another project.
   * @throws {ConflictException} `ISSUE_LINKED` when the issue still has a GitHub link.
   */
  async delete(userId: number, projectUuid: string, issueUuid: string): Promise<IssueDeleteResponse> {
    await this.dataSource.transaction('READ COMMITTED', async (manager) => {
      const project = await this.access.findLiveProject(userId, projectUuid, manager, { lock: true });
      const issue = await this.access.findIssueInProject(project, issueUuid, manager, { lock: true });

      if (await this.markers.hasLink(manager, issue.id)) throw issueLinked();

      await this.dependencies.lockForIssue(manager, issue.id);
      await this.dependencies.deleteForIssue(manager, issue.id);
      await this.subIssues.lockForIssue(manager, issue.id);
      await this.subIssues.deleteForIssue(manager, issue.id);
      await this.labels.deleteForIssue(manager, issue.id);
      await this.queues.removeForIssues(manager, [issue.id]);
      await this.claims.deleteForIssues(manager, [issue.id]);
      await this.store.delete(manager, issue.id);
    });

    return issueDeleteResponse();
  }

  /**
   * The edit transaction: no project lock, the issue row locked, then the write and the marker.
   * @param {EntityManager} manager - The transaction manager.
   * @param {number} userId - The session's user.
   * @param {string} projectUuid - The project's public id.
   * @param {string} issueUuid - The issue's public id.
   * @param {EditIssueInput} input - The validated input.
   * @returns {Promise<EditOutcome>} The stored issue and the bumped link id, if any.
   */
  async #editIn(
    manager: EntityManager,
    userId: number,
    projectUuid: string,
    issueUuid: string,
    input: EditIssueInput,
  ): Promise<EditOutcome> {
    const project = await this.access.findLiveProject(userId, projectUuid, manager);
    const issue = await this.access.findIssueInProject(project, issueUuid, manager, { lock: true });
    const changes = changesOf(issue, input);
    const labels = await this.labels.changedSet(manager, issue.id, input.labels);

    if (changes === null && labels === null) return { issue, linkId: null };

    const updatedAt = this.clock.now();

    await this.store.update(manager, issue.id, changes ?? {}, updatedAt);

    if (labels !== null) await this.labels.replace(manager, issue.id, labels, stampOf(this.clock));

    const linkId = await this.markers.upsertForEdit(manager, issue.id, stampOf(this.clock));

    return { issue: Object.assign(issue, changes, { updatedAt }), linkId };
  }

  /**
   * Runs the sync trigger for a bumped marker. A failure is logged with the link id only (never
   * content) and never fails the request: the marker is the durable record.
   * @param {number} linkId - The link whose marker was bumped.
   * @returns {void}
   */
  #afterCommit(linkId: number): void {
    try {
      this.syncTrigger.afterCommit([linkId]);
    } catch (error) {
      this.logger.error('issues sync trigger failed', {
        context: 'IssuesService',
        linkIds: [linkId],
        errorClass: error instanceof Error ? error.constructor.name : typeof error,
      });
    }
  }
}

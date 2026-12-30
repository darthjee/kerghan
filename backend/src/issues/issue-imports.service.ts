import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { IssueImport } from './entities/issue-import.entity.js';
import type { IssuesProject } from './entities/issues-project.entity.js';
import { issuesLimitReached } from './issue-http-errors.js';
import { IssueImportStore } from './issue-import-store.js';
import { importView, type ImportView, isRunning } from './issue-import-view.js';
import { issueLinkRateLimited } from './issue-link-http-errors.js';
import { IssueLinkRateLimiter } from './issue-link-rate-limiter.js';
import { IssueStore } from './issue-store.js';
import { IssuesAccess } from './issues-access.js';
import { IssuesConfig } from './issues-config.js';
import { ISSUES_IMPORT_JOB } from './jobs/issues-import.job.js';
import { projectHasNoRepository, projectRepositoryUnavailable } from './project-http-errors.js';
import { stampOf } from './timestamps.js';
import type { ImportResponse, ImportStatusResponse, TriggerResult } from './types/issues-api.types.js';
import { Clock } from '../core/clock.js';
import { LoggerService } from '../core/logger.service.js';
import { RepositoriesService } from '../repositories/repositories.service.js';
import { WorkersService } from '../workers/workers.service.js';

/** A project refresh starts no import when the last successful one finished under this long ago (60 s). */
export const IMPORT_COOLDOWN_MS = 60_000;

/** The run a start answers with, and whether it is a new one. */
interface Claimed {
  row: IssueImport;
  started: boolean;
}

/**
 * The bulk import's start and state (`docs/agents/backend/routes/issues/github-link.md#bulk-import`),
 * for the two import routes and the project refresh. A run is started under the project row lock
 * (one per project) and its `issues.import` job enqueued after the commit; nothing here calls GitHub.
 */
@Injectable()
export class IssueImportsService {
  /**
   * @param {IssuesAccess} access - The single "this user's live project, or 404" check.
   * @param {IssueLinkRateLimiter} limiter - The per-user link-creation window.
   * @param {IssueStore} issues - The cap count.
   * @param {IssuesConfig} config - Supplies `maxIssuesPerProject`.
   * @param {RepositoriesService} repositories - The project's repository status.
   * @param {IssueImportStore} store - The import state.
   * @param {WorkersService} workers - Enqueues the job.
   * @param {DataSource} dataSource - Opens the transactions.
   * @param {Clock} clock - The time source.
   * @param {LoggerService} logger - Safe-field logs only.
   */
  constructor(
    private readonly access: IssuesAccess,
    private readonly limiter: IssueLinkRateLimiter,
    private readonly issues: IssueStore,
    private readonly config: IssuesConfig,
    private readonly repositories: RepositoriesService,
    private readonly store: IssueImportStore,
    private readonly workers: WorkersService,
    private readonly dataSource: DataSource,
    private readonly clock: Clock,
    private readonly logger: LoggerService,
  ) {}

  /**
   * Starts the project's import, or answers the one already running. The refusals come in the
   * single import's order: rate limit, project, cap, repository.
   * @param {number} userId - The session's user.
   * @param {string} projectUuid - The project's public id.
   * @returns {Promise<TriggerResult<ImportResponse>>} `202` for a new run, `200` for a running one.
   * @throws {HttpException} `ISSUE_LINK_RATE_LIMITED`, `NOT_FOUND`, `ISSUES_LIMIT_REACHED`,
   *   `PROJECT_HAS_NO_REPOSITORY` or `PROJECT_REPOSITORY_UNAVAILABLE`.
   */
  async start(userId: number, projectUuid: string): Promise<TriggerResult<ImportResponse>> {
    const decision = this.limiter.consume(userId);

    if (!decision.allowed) throw issueLinkRateLimited(Math.ceil(decision.retryAfterMs / 1000));

    const project = await this.access.findLiveProject(userId, projectUuid);

    if (await this.#isFull(project.id)) throw issuesLimitReached();

    await this.#assertRepository(userId, project);

    const { row, started } = await this.#claimRun(userId, projectUuid);

    return { status: started ? 202 : 200, body: { import: importView(row, this.clock.now()) } };
  }

  /**
   * @param {number} userId - The session's user.
   * @param {string} projectUuid - The project's public id.
   * @returns {Promise<ImportStatusResponse>} The import state, or `null` when never imported.
   * @throws {NotFoundException} `NOT_FOUND` when no live project of this user has that uuid.
   */
  async status(userId: number, projectUuid: string): Promise<ImportStatusResponse> {
    const project = await this.access.findLiveProject(userId, projectUuid);

    return { import: await this.#current(project.id) };
  }

  /**
   * The project refresh's import: none is started for a full project or one successfully imported
   * under 60 seconds ago. A failure is logged and never fails the refresh.
   * @param {number} userId - The session's user.
   * @param {IssuesProject} project - The live project, its repository already checked.
   * @returns {Promise<ImportView | null>} The import state, or `null` when it never ran (or cannot be read).
   */
  async startForRefresh(userId: number, project: IssuesProject): Promise<ImportView | null> {
    try {
      if (!await this.#isFull(project.id)) {
        await this.#claimRun(userId, project.uuid, (row) => this.#isCoolingDown(row));
      }

      return await this.#current(project.id);
    } catch (error) {
      this.#logFailure('issues refresh import failed', project.id, error);

      return this.#current(project.id).catch(() => null);
    }
  }

  /**
   * Under the project row lock, keeps the running (or skipped) run or writes a new one; a new one is
   * enqueued after the commit.
   * @param {number} userId - The session's user.
   * @param {string} projectUuid - The project's public id.
   * @param {(row: IssueImport) => boolean} [skip] - Whether an ended run is kept.
   * @returns {Promise<Claimed>} The run.
   */
  async #claimRun(userId: number, projectUuid: string, skip: (row: IssueImport) => boolean = () => false): Promise<Claimed> {
    const claimed = await this.dataSource.transaction(async (manager): Promise<Claimed> => {
      const project = await this.access.findLiveProject(userId, projectUuid, manager, { lock: true });
      const existing = await this.store.findByProject(manager, project.id);

      if (existing !== null && (isRunning(existing, this.clock.now()) || skip(existing))) return { row: existing, started: false };

      return { row: await this.store.start(manager, project.id, stampOf(this.clock)), started: true };
    });

    if (claimed.started) this.#enqueue(claimed.row.projectId);

    return claimed;
  }

  /**
   * A lost enqueue is logged only: the run reads as `interrupted` after the lease.
   * @param {number} projectId - The project.
   * @returns {void}
   */
  #enqueue(projectId: number): void {
    try {
      this.workers.enqueue(ISSUES_IMPORT_JOB, { projectId });
    } catch (error) {
      this.#logFailure('issues import enqueue failed', projectId, error);
    }
  }

  /**
   * @param {IssueImport} row - An ended run.
   * @returns {boolean} Whether it succeeded under 60 seconds ago.
   */
  #isCoolingDown(row: IssueImport): boolean {
    return row.state === 'done' && row.finishedAt !== null
      && this.clock.now().getTime() - row.finishedAt.getTime() < IMPORT_COOLDOWN_MS;
  }

  /**
   * @param {number} projectId - The project.
   * @returns {Promise<boolean>} Whether it is at the issue cap.
   */
  async #isFull(projectId: number): Promise<boolean> {
    return await this.issues.countInProject(this.dataSource.manager, projectId) >= this.config.maxIssuesPerProject;
  }

  /**
   * @param {number} projectId - The project.
   * @returns {Promise<ImportView | null>} Its import state.
   */
  async #current(projectId: number): Promise<ImportView | null> {
    const row = await this.store.findByProject(this.dataSource.manager, projectId);

    return row === null ? null : importView(row, this.clock.now());
  }

  /**
   * @param {number} userId - The session's user.
   * @param {IssuesProject} project - The live project.
   * @returns {Promise<void>} Refuses no repository, or a dangling or Unavailable one.
   */
  async #assertRepository(userId: number, project: IssuesProject): Promise<void> {
    if (project.repositoryId === null) throw projectHasNoRepository();

    const summary = (await this.repositories.projectSummaries(userId, [project.repositoryId])).get(project.repositoryId);

    if (summary === undefined || summary.status === 'unavailable') throw projectRepositoryUnavailable();
  }

  /**
   * @param {string} message - What failed.
   * @param {number} projectId - The project.
   * @param {unknown} error - The error; only its class is logged.
   * @returns {void}
   */
  #logFailure(message: string, projectId: number, error: unknown): void {
    this.logger.error(message, {
      context: 'IssueImportsService',
      projectId,
      errorClass: error instanceof Error ? error.constructor.name : typeof error,
    });
  }
}

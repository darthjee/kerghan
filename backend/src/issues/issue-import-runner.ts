import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { RunEnd } from './issue-import-guards.js';
import { type ImportRun, IssueImportStore } from './issue-import-store.js';
import { IssueImportWalk, type WalkProgress } from './issue-import-walk.js';
import { IssueReconcileQueue } from './issue-reconcile-queue.js';
import { stampOf } from './timestamps.js';
import { Clock } from '../core/clock.js';
import { LoggerService } from '../core/logger.service.js';

/**
 * One run of a project's bulk import (`docs/agents/specs/next-workable-issue/import.md#execution`):
 * it claims the run, walks the listing, writes how it ended and then enqueues the reconciles of the
 * new links that hint at a parent or blockers. Nothing is retried. Logs carry the project id, the
 * outcome and counts only.
 */
@Injectable()
export class IssueImportRunner {
  /**
   * @param {IssueImportStore} store - The claim and the end of a run.
   * @param {IssueImportWalk} walk - The guards and the listing walk.
   * @param {IssueReconcileQueue} queue - The reconciles, through the per-link dedupe.
   * @param {DataSource} dataSource - The default connection.
   * @param {Clock} clock - The time source.
   * @param {LoggerService} logger - Safe-field logs only.
   */
  constructor(
    private readonly store: IssueImportStore,
    private readonly walk: IssueImportWalk,
    private readonly queue: IssueReconcileQueue,
    private readonly dataSource: DataSource,
    private readonly clock: Clock,
    private readonly logger: LoggerService,
  ) {}

  /**
   * Runs the project's waiting import, if no other job took it.
   * @param {number} projectId - The project's internal id.
   * @returns {Promise<void>}
   */
  async run(projectId: number): Promise<void> {
    const run = await this.store.claim(this.dataSource.manager, projectId, stampOf(this.clock));

    if (run === null) return;

    const progress: WalkProgress = { imported: 0, skipped: 0, capReached: false, hinted: [], ignored: 0 };

    try {
      await this.#finish(run, projectId, await this.#walk(run, projectId, progress), progress);
    } finally {
      for (const linkId of progress.hinted) this.queue.enqueue(linkId);
    }
  }

  /**
   * @param {ImportRun} run - The claimed run.
   * @param {number} projectId - The project.
   * @param {WalkProgress} progress - The totals.
   * @returns {Promise<RunEnd>} How it ends; an internal error ends it `interrupted`.
   */
  async #walk(run: ImportRun, projectId: number, progress: WalkProgress): Promise<RunEnd> {
    try {
      return await this.walk.run(run, projectId, progress);
    } catch (error) {
      this.logger.error('issues import failed', {
        context: 'IssueImportRunner',
        projectId,
        errorClass: error instanceof Error ? error.constructor.name : typeof error,
      });

      return { state: 'failed', failureReason: 'interrupted' };
    }
  }

  /**
   * @param {ImportRun} run - The run.
   * @param {number} projectId - The project.
   * @param {RunEnd} end - How it ends, or `null` to write nothing.
   * @param {WalkProgress} progress - The totals, for the log.
   * @returns {Promise<void>}
   */
  async #finish(run: ImportRun, projectId: number, end: RunEnd, progress: WalkProgress): Promise<void> {
    if (end !== null) await this.store.finish(this.dataSource.manager, run, end, stampOf(this.clock));

    this.logger.info('issues import ended', {
      context: 'IssueImportRunner',
      projectId,
      outcome: outcomeOf(end),
      imported: progress.imported,
      skipped: progress.skipped,
      ignored: progress.ignored,
    });
  }
}

/**
 * @param {RunEnd} end - How a run ended.
 * @returns {string} `stopped`, `done` or the failure reason.
 */
function outcomeOf(end: RunEnd): string {
  if (end === null) return 'stopped';

  return end.state === 'done' ? 'done' : end.failureReason;
}

import { Job, type JobLogger, type JobParams } from 'deku-swarm';
import type { IssueImportRunner } from '../issue-import-runner.js';

/** The name the job is registered and enqueued under. */
export const ISSUES_IMPORT_JOB = 'issues.import';

/**
 * The bulk import job (`docs/agents/specs/next-workable-issue/import.md#execution`). Its params are
 * `{ projectId }` only; the runner arrives as an injected attribute. It has no automatic retry (one
 * attempt, and it never fails): a repeat of the import is the retry.
 */
export class IssuesImportJob extends Job {
  readonly #runner: IssueImportRunner;
  readonly #projectId: number | null;

  /**
   * @param {JobParams} params - `{ projectId }` plus the injected runner.
   */
  constructor(params: JobParams = {}) {
    super(params);
    this.#runner = params.runner as IssueImportRunner;
    this.#projectId = Number.isInteger(params.projectId) ? params.projectId as number : null;
  }

  /**
   * @returns {number} One attempt: the job is never retried.
   */
  get maxRetries(): number {
    return 1;
  }

  /**
   * Runs the project's import. An error (the run could not even be claimed or ended) is logged with
   * its class only; the run then reads as `interrupted` after the lease.
   * @param {JobLogger} [logger] - The worker's logger.
   * @returns {Promise<void>} Always resolves.
   */
  async perform(logger?: JobLogger): Promise<void> {
    if (this.#projectId === null) {
      logger?.warn('issues import skipped: no project id');
      return;
    }

    try {
      await this.#runner.run(this.#projectId);
    } catch (error) {
      logger?.error(`issues import project=${this.#projectId} failed: ${error instanceof Error ? error.constructor.name : typeof error}`);
    }
  }
}

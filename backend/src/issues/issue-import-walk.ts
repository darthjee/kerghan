import { Injectable } from '@nestjs/common';
import { listingVerdict, type ListingFailure } from './issue-import-failures.js';
import { type ImportTarget, IssueImportGuards, type RunEnd } from './issue-import-guards.js';
import { type ImportProgress, IssueImportPageWriter, type PageContext } from './issue-import-page-writer.js';
import type { ImportRun } from './issue-import-store.js';
import { IssueRateLimitPauses } from './issue-rate-limit-pauses.js';
import { wholeSeconds } from './timestamps.js';
import { IntegrationsGithubService } from '../integrations/integrations-github.public.js';

/** What a run found besides its stored counts. */
export interface WalkProgress extends ImportProgress {
  /** The listing entries that could not be parsed. */
  ignored: number;
}

/**
 * The listing walk of one run: the guards, then page after page with no lock held, falling back to
 * the next integration on a credential failure, each page written by `IssueImportPageWriter`.
 */
@Injectable()
export class IssueImportWalk {
  /**
   * @param {IssueImportGuards} guards - The checks before any GitHub call.
   * @param {IssueImportPageWriter} writer - The page transaction.
   * @param {IntegrationsGithubService} github - The open-issue listing.
   * @param {IssueRateLimitPauses} pauses - The per-integration pause.
   */
  constructor(
    private readonly guards: IssueImportGuards,
    private readonly writer: IssueImportPageWriter,
    private readonly github: IntegrationsGithubService,
    private readonly pauses: IssueRateLimitPauses,
  ) {}

  /**
   * @param {ImportRun} run - The claimed run.
   * @param {number} projectId - The project.
   * @param {WalkProgress} progress - The totals, updated as pages are committed.
   * @returns {Promise<RunEnd>} How the run ends.
   */
  async run(run: ImportRun, projectId: number, progress: WalkProgress): Promise<RunEnd> {
    const guarded = await this.guards.check(projectId);

    if (guarded.kind === 'end') return guarded.end;

    const { target } = guarded;
    const context = { run, projectId, userId: target.userId, repositoryId: target.repositoryId };

    return this.#pages(context, target, progress);
  }

  /**
   * @param {PageContext} context - The run.
   * @param {ImportTarget} target - The repository and candidates.
   * @param {WalkProgress} progress - The totals.
   * @returns {Promise<RunEnd>} How the run ends.
   */
  async #pages(context: PageContext, target: ImportTarget, progress: WalkProgress): Promise<RunEnd> {
    const free = [...target.free];
    let page = 1;

    while (free.length > 0) {
      const listed = await this.github.listOpenIssues(target.userId, free[0], target.repo, page);

      if (listed.kind !== 'ok') {
        const end = this.#failure(listed, free[0]);

        if (end !== undefined) return end;

        free.shift();
        continue;
      }

      progress.ignored += listed.ignored;

      const written = await this.writer.write(context, listed, progress);

      if (written.kind !== 'written') return stoppedEnd(written.kind);
      if (progress.capReached || !listed.hasNext) return { state: 'done' };

      page += 1;
    }

    // A paused candidate may still serve the repository, so this is not a credential failure yet.
    return target.paused.length > 0 ? this.guards.waitingEnd(target.paused) : { state: 'failed', failureReason: 'credential_unusable' };
  }

  /**
   * @param {ListingFailure} listed - The answer that is not a page.
   * @param {number} integrationId - The integration that gave it.
   * @returns {RunEnd | undefined} How the run ends, or `undefined` to try the next candidate.
   */
  #failure(listed: ListingFailure, integrationId: number): RunEnd | undefined {
    const verdict = listingVerdict(listed);

    switch (verdict.kind) {
      case 'fallback':
        return undefined;
      case 'rate_limited':
        return {
          state: 'failed',
          failureReason: 'rate_limited',
          retryAt: wholeSeconds(this.pauses.pause(integrationId, verdict.resetAt)),
        };
      default:
        return { state: 'failed', failureReason: verdict.reason };
    }
  }
}

/**
 * @param {'project_gone' | 'superseded' | 'repository_changed'} kind - Why a page was not written.
 * @returns {RunEnd} `repository_changed` ends the run; otherwise nothing is written.
 */
function stoppedEnd(kind: 'project_gone' | 'superseded' | 'repository_changed'): RunEnd {
  return kind === 'repository_changed' ? { state: 'failed', failureReason: 'repository_changed' } : null;
}

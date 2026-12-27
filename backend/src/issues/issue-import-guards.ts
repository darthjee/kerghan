import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { IssuesProject } from './entities/issues-project.entity.js';
import { IssueCandidates } from './issue-candidates.js';
import type { ImportEnd } from './issue-import-store.js';
import type { ImportFailureReason } from './issue-import-view.js';
import { IssueRateLimitPauses } from './issue-rate-limit-pauses.js';
import { IssueStore } from './issue-store.js';
import { IssuesConfig } from './issues-config.js';
import { ProjectStore } from './project-store.js';
import { wholeSeconds } from './timestamps.js';
import { AccountHandleService } from '../auth/account-handle.service.js';
import type { GithubIssueRepo } from '../integrations/integrations-github.public.js';
import { RepositoriesService } from '../repositories/repositories.service.js';

/** How a run ends; `null` leaves the state as it is (the project is gone). */
export type RunEnd = (ImportEnd & { capReached?: boolean }) | null;

/** What the guards hand to the walk. */
export interface ImportTarget {
  userId: number;
  projectId: number;
  repositoryId: number;
  repo: GithubIssueRepo;
  /** The candidates that are not paused, in order. */
  free: number[];
  /** The candidates paused by a rate limit. */
  paused: number[];
}

/** The guards passed, or the run ends here. */
export type Guarded = { kind: 'ready'; target: ImportTarget } | { kind: 'end'; end: RunEnd };

/**
 * The checks of a run before any GitHub call (`docs/agents/specs/next-workable-issue/import.md#execution`),
 * those of the reconcile: the project is live, its owner approved, its repository not Unavailable,
 * it has room, an integration resolves and not every candidate is paused.
 */
@Injectable()
export class IssueImportGuards {
  /**
   * @param {ProjectStore} projects - The project.
   * @param {IssueStore} issues - The cap count.
   * @param {IssueCandidates} candidates - The integrations that may serve the repository.
   * @param {IssueRateLimitPauses} pauses - The in-memory rate-limit pauses.
   * @param {AccountHandleService} accounts - Auth's approval check.
   * @param {RepositoriesService} repositories - The repository's status and names.
   * @param {IssuesConfig} config - Supplies `maxIssuesPerProject`.
   * @param {DataSource} dataSource - The default connection.
   */
  constructor(
    private readonly projects: ProjectStore,
    private readonly issues: IssueStore,
    private readonly candidates: IssueCandidates,
    private readonly pauses: IssueRateLimitPauses,
    private readonly accounts: AccountHandleService,
    private readonly repositories: RepositoriesService,
    private readonly config: IssuesConfig,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * @param {number} projectId - The project's internal id.
   * @returns {Promise<Guarded>} What the walk needs, or how the run ends.
   */
  async check(projectId: number): Promise<Guarded> {
    const project = await this.projects.findLiveById(projectId, this.dataSource.manager);

    if (project === null) return { kind: 'end', end: null };
    if (!await this.accounts.isApproved(project.userId)) return failed('interrupted');

    return this.#checkRepository(project);
  }

  /**
   * @param {number[]} paused - Paused candidates.
   * @returns {RunEnd} `rate_limited` until the earliest reset among them.
   */
  waitingEnd(paused: number[]): RunEnd {
    const resetAt = this.pauses.earliestPause(paused)?.resetAt;

    return { state: 'failed', failureReason: 'rate_limited', retryAt: resetAt === undefined ? null : wholeSeconds(resetAt) };
  }
  /**
   * @param {IssuesProject} project - The live project of an approved owner.
   * @returns {Promise<Guarded>} What the walk needs, or how the run ends.
   */
  async #checkRepository(project: IssuesProject): Promise<Guarded> {
    const { userId, repositoryId, id: projectId } = project;
    const repo = repositoryId === null ? null : await this.#repository(userId, repositoryId);

    if (repo === null || repositoryId === null) return failed('repository_unavailable');

    if (await this.issues.countInProject(this.dataSource.manager, projectId) >= this.config.maxIssuesPerProject) {
      return { kind: 'end', end: { state: 'done', capReached: true } };
    }

    const resolution = await this.candidates.resolve(userId, repositoryId);

    if (resolution.kind === 'none') return failed('credential_unusable');

    const paused = resolution.ids.filter((id) => this.pauses.isPaused(id));
    const free = resolution.ids.filter((id) => !paused.includes(id));

    if (free.length === 0) return { kind: 'end', end: this.waitingEnd(paused) };

    return { kind: 'ready', target: { userId, projectId, repositoryId, repo, free, paused } };
  }




  /**
   * @param {number} userId - The owner.
   * @param {number} repositoryId - The project's repository.
   * @returns {Promise<GithubIssueRepo | null>} Its id and names, or `null` when it is dangling or
   *   Unavailable (Unknown is allowed).
   */
  async #repository(userId: number, repositoryId: number): Promise<GithubIssueRepo | null> {
    const summary = (await this.repositories.projectSummaries(userId, [repositoryId])).get(repositoryId);

    return summary === undefined || summary.status === 'unavailable'
      ? null
      : { githubId: summary.githubId, owner: summary.owner, name: summary.name };
  }
}

/**
 * @param {ImportFailureReason} failureReason - Why.
 * @returns {Guarded} The run ends `failed`.
 */
function failed(failureReason: ImportFailureReason): Guarded {
  return { kind: 'end', end: { state: 'failed', failureReason } };
}

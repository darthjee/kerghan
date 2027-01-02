import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import type { Issue } from './entities/issue.entity.js';
import type { IssuesProject } from './entities/issues-project.entity.js';
import { issueNextRateLimited } from './issue-claim-http-errors.js';
import { IssueClaimStore } from './issue-claim-store.js';
import { IssueNextQuery, type NextCriteria } from './issue-next-query.js';
import { IssueNextRateLimiter } from './issue-next-rate-limiter.js';
import { IssuePresenter } from './issue-presenter.js';
import { IssueStore } from './issue-store.js';
import { IssueSubIssueStore } from './issue-sub-issue-store.js';
import { IssuesAccess } from './issues-access.js';
import { projectNotFound } from './project-http-errors.js';
import { ProjectStore } from './project-store.js';
import { stampOf } from './timestamps.js';
import type { IssueClaimResponse, NextIssueInput, NextIssueResponse } from './types/issues-api.types.js';
import { Clock } from '../core/clock.js';
import { labelKey } from '../core/label-key.js';
import { RepositoriesService } from '../repositories/repositories.service.js';

/** What the selection transaction hands back. */
interface Selection {
  issue: Issue | null;
  claim: IssueClaimResponse | null;
  blockedCount: number;
  claimedCount: number;
}

/**
 * `POST /issues/next.json` (`docs/agents/backend/routes/issues/next-issue.md`): the next
 * workable issue of one of the caller's repositories, optionally claimed. It answers from the
 * stored rows only and never calls GitHub.
 */
@Injectable()
export class IssueNextService {
  /**
   * @param {IssueNextRateLimiter} limiter - The per-user window of this route.
   * @param {RepositoriesService} repositories - Resolves the repository among the caller's rows.
   * @param {ProjectStore} projects - Finds and locks the caller's project on it.
   * @param {IssuesAccess} access - Resolves the `epic` among the caller's issues.
   * @param {IssueSubIssueStore} subIssues - Walks the `epic`'s descendants.
   * @param {IssueNextQuery} query - The filters, counts and ordering.
   * @param {IssueStore} issues - Reads and locks the selected issue.
   * @param {IssueClaimStore} claims - Writes the claim.
   * @param {IssuePresenter} presenter - Builds the issue object.
   * @param {DataSource} dataSource - Opens the transaction.
   * @param {Clock} clock - The time source of the claims.
   */
  constructor(
    private readonly limiter: IssueNextRateLimiter,
    private readonly repositories: RepositoriesService,
    private readonly projects: ProjectStore,
    private readonly access: IssuesAccess,
    private readonly subIssues: IssueSubIssueStore,
    private readonly query: IssueNextQuery,
    private readonly issues: IssueStore,
    private readonly claims: IssueClaimStore,
    private readonly presenter: IssuePresenter,
    private readonly dataSource: DataSource,
    private readonly clock: Clock,
  ) {}

  /**
   * Selects, and claims when asked, in one transaction that locks the project row first, so two
   * requests never claim the same issue. The rate limit comes before any lookup.
   * @param {number} userId - The session's user.
   * @param {NextIssueInput} input - The validated filters and claim.
   * @returns {Promise<NextIssueResponse>} `{ issue, claim, blockedCount, claimedCount }`.
   * @throws {HttpException} `ISSUE_NEXT_RATE_LIMITED` (429) when the user's window is full.
   * @throws {NotFoundException} `NOT_FOUND` for a repository without a live project of this user,
   *   or an `epic` that is not one of their issues.
   */
  async next(userId: number, input: NextIssueInput): Promise<NextIssueResponse> {
    const decision = this.limiter.consume(userId, 1);

    if (!decision.allowed) throw issueNextRateLimited(Math.ceil(decision.retryAfterMs / 1000));

    const project = await this.#findProject(userId, input.repository ?? '');
    const { issue, ...selection } = await this.dataSource.transaction(
      'READ COMMITTED',
      (manager) => this.#selectIn(manager, userId, project, input),
    );

    return { issue: issue === null ? null : await this.presenter.present(issue), ...selection };
  }

  /**
   * @param {number} userId - The session's user.
   * @param {string} fullName - `owner/name`.
   * @returns {Promise<IssuesProject>} The caller's live project on that repository.
   * @throws {NotFoundException} `NOT_FOUND`, the same for an unknown repository and one without a project.
   */
  async #findProject(userId: number, fullName: string): Promise<IssuesProject> {
    const lookup = await this.repositories.resolveForProject(userId, { fullName });
    const project = lookup === null ? null : await this.projects.findLiveByRepository(userId, lookup.repositoryId);

    if (project === null) throw projectNotFound();

    return project;
  }

  /**
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} userId - The session's user.
   * @param {IssuesProject} found - The project as resolved before the transaction.
   * @param {NextIssueInput} input - The filters and claim.
   * @returns {Promise<Selection>} The issue, its claim and the counts.
   */
  async #selectIn(manager: EntityManager, userId: number, found: IssuesProject, input: NextIssueInput): Promise<Selection> {
    const project = await this.projects.findLiveById(found.id, manager, { lock: true });

    // Deleted, or moved to another repository, since it was resolved.
    if (project === null || project.repositoryId !== found.repositoryId) throw projectNotFound();

    const criteria = await this.#criteria(manager, userId, project.id, input);
    const issue = await this.#pick(manager, criteria, input.claim !== null);
    // Counted before the claim is written, so the issue just claimed is not among the claimed.
    const counts = await this.query.leftOut(manager, criteria);
    const claim = issue === null || input.claim === null ? null : await this.#claim(manager, issue.id, input.claim.leaseSeconds);

    return { issue, claim, ...counts };
  }

  /**
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} userId - The session's user.
   * @param {number} projectId - The requested project.
   * @param {NextIssueInput} input - The filters.
   * @returns {Promise<NextCriteria>} The query's criteria.
   */
  async #criteria(manager: EntityManager, userId: number, projectId: number, input: NextIssueInput): Promise<NextCriteria> {
    const epic = input.epic === null ? null : await this.access.findOwnIssue(userId, input.epic, manager);

    return {
      scope: { projectId },
      labelKeys: input.labels.map(labelKey),
      excludedKeys: input.excludeLabels.map(labelKey),
      priorityKeys: input.priorityLabels.map(labelKey),
      epicIssueIds: epic === null ? null : await this.subIssues.descendantIds(manager, epic.id),
      now: this.clock.now(),
    };
  }

  /**
   * The first workable issue. To claim it, its row is locked and it is checked again, since an edit
   * takes no project lock; one that stopped being workable is passed over.
   * @param {EntityManager} manager - The transaction's manager.
   * @param {NextCriteria} criteria - The filters.
   * @param {boolean} lock - Whether the issue is going to be claimed.
   * @returns {Promise<Issue | null>} The issue, or `null` when nothing is workable.
   */
  async #pick(manager: EntityManager, criteria: NextCriteria, lock: boolean): Promise<Issue | null> {
    for (;;) {
      const issueId = await this.query.findWorkable(manager, criteria);

      if (issueId === null) return null;
      if (!lock) return this.issues.findById(manager, issueId);

      const issue = await this.issues.lockById(manager, issueId);

      if (issue !== null && await this.query.findWorkable(manager, criteria, issueId) !== null) return issue;
    }
  }

  /**
   * @param {EntityManager} manager - The transaction's manager, holding the issue lock.
   * @param {number} issueId - The issue to claim.
   * @param {number} leaseSeconds - The lease.
   * @returns {Promise<IssueClaimResponse>} The new claim, the one place its id is handed out.
   */
  async #claim(manager: EntityManager, issueId: number, leaseSeconds: number): Promise<IssueClaimResponse> {
    const createdAt = stampOf(this.clock);
    const expiresAt = new Date(createdAt.getTime() + leaseSeconds * 1000);
    const uuid = randomUUID();

    await this.claims.replace(manager, { uuid, issueId, expiresAt, createdAt });

    return { id: uuid, expiresAt: expiresAt.toISOString() };
  }
}

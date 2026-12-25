import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DEPENDENCY_PAIR_INDEX, duplicateEntryIndex } from './duplicate-entry.js';
import type { Issue } from './entities/issue.entity.js';
import { IssueDependencyCounts } from './issue-dependency-counts.js';
import { issueDependencyAlreadyExists, issueDependencyNotFound, issueSelfDependency } from './issue-dependency-http-errors.js';
import { IssueDependencyPresenter } from './issue-dependency-presenter.js';
import { IssueDependencyStore } from './issue-dependency-store.js';
import { IssueEditRateLimiter } from './issue-edit-rate-limiter.js';
import { issueEditRateLimited } from './issue-http-errors.js';
import { IssuesAccess } from './issues-access.js';
import { stampOf } from './timestamps.js';
import type {
  BlockedByAddInput,
  BlockedByListResponse,
  BlockedByRemoveInput,
  BlockedByWriteResponse,
  BlockingListResponse,
} from './types/issues-api.types.js';
import { Clock } from '../core/clock.js';

/**
 * The "blocked by" dependency routes
 * (`docs/agents/specs/issue-dependencies/api.md`): `:issueId` is always the **blocked** issue;
 * `blockingIssueId` (`add`/`remove`) is the other issue's public uuid, resolved only among the
 * caller's own issues, possibly in a different project. Analysis only: no route here ever refuses
 * close, reopen or delete because of a dependency (`sync.md#scope-analysis-only-no-enforcement`).
 * `add`/`remove` share the existing `ISSUE_EDIT_RATE_LIMITED` bucket (weight 1); the two list
 * routes are plain reads.
 */
@Injectable()
export class IssueDependenciesService {
  /**
   * @param {IssuesAccess} access - The single "this user's live project/issue, or 404" check.
   * @param {IssueDependencyStore} store - The `issues_dependencies` reads and writes.
   * @param {IssueDependencyPresenter} presenter - Builds the list entries.
   * @param {IssueDependencyCounts} counts - The additive `blockedByCount`.
   * @param {IssueEditRateLimiter} limiter - The shared per-user edit window.
   * @param {DataSource} dataSource - The default connection, for the insert/delete statements.
   * @param {Clock} clock - The time source of `created_at`.
   */
  constructor(
    private readonly access: IssuesAccess,
    private readonly store: IssueDependencyStore,
    private readonly presenter: IssueDependencyPresenter,
    private readonly counts: IssueDependencyCounts,
    private readonly limiter: IssueEditRateLimiter,
    private readonly dataSource: DataSource,
    private readonly clock: Clock,
  ) {}

  /**
   * `POST /projects/:projectId/issues/:issueId/blocked-by.json`. Every issue that blocks `:issueId`.
   * @param {number} userId - The session's user.
   * @param {string} projectUuid - The project's public id.
   * @param {string} issueUuid - The blocked issue's public id.
   * @returns {Promise<BlockedByListResponse>} `{ blockedBy }`.
   * @throws {NotFoundException} `NOT_FOUND` for a missing project, or an issue that is missing or in another project.
   */
  async listBlockedBy(userId: number, projectUuid: string, issueUuid: string): Promise<BlockedByListResponse> {
    const issue = await this.#findIssue(userId, projectUuid, issueUuid);

    return { blockedBy: await this.presenter.blockedBy(issue.id) };
  }

  /**
   * `POST /projects/:projectId/issues/:issueId/blocking.json`. Every issue `:issueId` blocks
   * (read-only, the reverse direction: always a local query, never a GitHub call).
   * @param {number} userId - The session's user.
   * @param {string} projectUuid - The project's public id.
   * @param {string} issueUuid - The blocking issue's public id.
   * @returns {Promise<BlockingListResponse>} `{ blocking }`.
   * @throws {NotFoundException} `NOT_FOUND` for a missing project, or an issue that is missing or in another project.
   */
  async listBlocking(userId: number, projectUuid: string, issueUuid: string): Promise<BlockingListResponse> {
    const issue = await this.#findIssue(userId, projectUuid, issueUuid);

    return { blocking: await this.presenter.blocking(issue.id) };
  }

  /**
   * `POST /projects/:projectId/issues/:issueId/blocked-by/add.json`. Adds a "blocked by" edge, in
   * the documented order of checks: the rate limit, the project and issue, `blockingIssueId`
   * resolving to the caller's own issue, self-reference, then the duplicate-pair refusal.
   * @param {number} userId - The session's user.
   * @param {string} projectUuid - The project's public id.
   * @param {string} issueUuid - The blocked issue's public id.
   * @param {BlockedByAddInput} input - The other issue's public uuid.
   * @returns {Promise<BlockedByWriteResponse>} The refreshed list plus `blockedByCount`.
   * @throws {HttpException} `ISSUE_EDIT_RATE_LIMITED` (429) when the user's window is full.
   * @throws {NotFoundException} `NOT_FOUND` for `:issueId` or a `blockingIssueId` not the caller's own.
   * @throws {UnprocessableEntityException} `ISSUE_SELF_DEPENDENCY` (422) when `blockingIssueId` resolves to `:issueId`.
   * @throws {ConflictException} `ISSUE_DEPENDENCY_ALREADY_EXISTS` (409) for a duplicate pair.
   */
  async add(userId: number, projectUuid: string, issueUuid: string, input: BlockedByAddInput): Promise<BlockedByWriteResponse> {
    this.#consumeRateLimit(userId);

    const issue = await this.#findIssue(userId, projectUuid, issueUuid);
    const blocking = await this.access.findOwnIssue(userId, input.blockingIssueId);

    if (blocking.id === issue.id) throw issueSelfDependency();

    try {
      await this.store.insert(this.dataSource.manager, {
        blockedIssueId: issue.id,
        blockingIssueId: blocking.id,
        createdAt: stampOf(this.clock),
      });
    } catch (error) {
      if (duplicateEntryIndex(error) === DEPENDENCY_PAIR_INDEX) throw issueDependencyAlreadyExists(issueUuid, input.blockingIssueId);

      throw error;
    }

    return this.#respond(issue.id);
  }

  /**
   * `POST /projects/:projectId/issues/:issueId/blocked-by/remove.json`. Removes a "blocked by"
   * edge, in the documented order of checks: the rate limit, the project and issue,
   * `blockingIssueId` resolving to the caller's own issue, then the row existing.
   * @param {number} userId - The session's user.
   * @param {string} projectUuid - The project's public id.
   * @param {string} issueUuid - The blocked issue's public id.
   * @param {BlockedByRemoveInput} input - The other issue's public uuid.
   * @returns {Promise<BlockedByWriteResponse>} The refreshed list plus `blockedByCount`.
   * @throws {HttpException} `ISSUE_EDIT_RATE_LIMITED` (429) when the user's window is full.
   * @throws {NotFoundException} `NOT_FOUND` for `:issueId` or a `blockingIssueId` not the caller's own.
   * @throws {ConflictException} `ISSUE_DEPENDENCY_NOT_FOUND` (409) when the pair is not a row.
   */
  async remove(userId: number, projectUuid: string, issueUuid: string, input: BlockedByRemoveInput): Promise<BlockedByWriteResponse> {
    this.#consumeRateLimit(userId);

    const issue = await this.#findIssue(userId, projectUuid, issueUuid);
    const blocking = await this.access.findOwnIssue(userId, input.blockingIssueId);

    if (!(await this.store.deleteByPair(this.dataSource.manager, issue.id, blocking.id))) throw issueDependencyNotFound();

    return this.#respond(issue.id);
  }

  /**
   * The rate limit shared with issue edits (weight 1); a refused call consumes nothing.
   * @param {number} userId - The session's user.
   * @returns {void}
   * @throws {HttpException} `ISSUE_EDIT_RATE_LIMITED` (429) when the user's window is full.
   */
  #consumeRateLimit(userId: number): void {
    const decision = this.limiter.consume(userId, 1);

    if (!decision.allowed) throw issueEditRateLimited(Math.ceil(decision.retryAfterMs / 1000));
  }

  /**
   * The project then the issue, both resolved the same way every other issue route does.
   * @param {number} userId - The session's user.
   * @param {string} projectUuid - The project's public id.
   * @param {string} issueUuid - The issue's public id.
   * @returns {Promise<Issue>} The issue.
   */
  async #findIssue(userId: number, projectUuid: string, issueUuid: string): Promise<Issue> {
    const project = await this.access.findLiveProject(userId, projectUuid);

    return this.access.findIssueInProject(project, issueUuid);
  }

  /**
   * The refreshed `blocked-by.json` shape plus `blockedByCount`, read once after a write.
   * @param {number} issueId - The blocked issue's internal id.
   * @returns {Promise<BlockedByWriteResponse>} `{ blockedBy, blockedByCount }`.
   */
  async #respond(issueId: number): Promise<BlockedByWriteResponse> {
    const [blockedBy, counts] = await Promise.all([this.presenter.blockedBy(issueId), this.counts.forIssue(issueId)]);

    return { blockedBy, blockedByCount: counts.blockedByCount };
  }
}

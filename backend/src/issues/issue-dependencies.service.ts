import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { DEPENDENCY_PAIR_INDEX, duplicateEntryIndex } from './duplicate-entry.js';
import type { Issue } from './entities/issue.entity.js';
import { IssueDependencyCounts } from './issue-dependency-counts.js';
import { issueDependencyAlreadyExists, issueDependencyNotFound, issueSelfDependency } from './issue-dependency-http-errors.js';
import { IssueDependencyPresenter } from './issue-dependency-presenter.js';
import { IssueDependencyRemovalQueue } from './issue-dependency-removal-queue.js';
import { IssueDependencyStore } from './issue-dependency-store.js';
import { IssueEditRateLimiter } from './issue-edit-rate-limiter.js';
import { issueEditRateLimited, issueNotFound } from './issue-http-errors.js';
import { IssueMarkers } from './issue-markers.js';
import { IssueStore } from './issue-store.js';
import { IssueSyncTrigger } from './issue-sync-trigger.js';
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
import { LoggerService } from '../core/logger.service.js';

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
   * @param {IssueMarkers} markers - Bumps the blocked issue's pending-write marker (T1, sync Step 3).
   * @param {IssueSyncTrigger} syncTrigger - The after-commit hook of a bumped marker.
   * @param {IssueDependencyRemovalQueue} removals - The in-memory, best-effort removal queue.
   * @param {DataSource} dataSource - The default connection, for the insert/delete statements.
   * @param {Clock} clock - The time source of `created_at`.
   * @param {LoggerService} logger - Safe-field logs only.
   * @param {IssueStore} issues - Locks the issue rows before a write.
   */
  constructor(
    private readonly access: IssuesAccess,
    private readonly store: IssueDependencyStore,
    private readonly presenter: IssueDependencyPresenter,
    private readonly counts: IssueDependencyCounts,
    private readonly limiter: IssueEditRateLimiter,
    private readonly markers: IssueMarkers,
    private readonly syncTrigger: IssueSyncTrigger,
    private readonly removals: IssueDependencyRemovalQueue,
    private readonly dataSource: DataSource,
    private readonly clock: Clock,
    private readonly logger: LoggerService,
    private readonly issues: IssueStore,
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

    const linkId = await this.dataSource.transaction((manager) => this.#insertAndBump(manager, issue, blocking.id, issueUuid, input));

    // A removal still queued for this pair would delete the edge just added.
    this.removals.discard(issue.id, blocking.id);
    this.#afterCommit(linkId);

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

    const linkId = await this.dataSource.transaction(async (manager) => {
      await this.#lockIssues(manager, issue.id, blocking.id);

      if (!(await this.store.deleteByPair(manager, issue.id, blocking.id))) throw issueDependencyNotFound();

      return this.markers.upsertForEdit(manager, issue.id, stampOf(this.clock));
    });

    if (linkId !== null) this.removals.enqueue(issue.id, blocking.id);

    this.#afterCommit(linkId);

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

  /**
   * Locks both issue rows, by ascending id (the module's lock order), so that no dependency row
   * outlives a concurrently deleted issue.
   * @param {EntityManager} manager - The transaction's manager.
   * @param {...number} issueIds - The internal ids.
   * @returns {Promise<void>}
   * @throws {NotFoundException} `NOT_FOUND` when one of them is gone.
   */
  async #lockIssues(manager: EntityManager, ...issueIds: number[]): Promise<void> {
    for (const issueId of [...issueIds].sort((a, b) => a - b)) {
      if (await this.issues.lockById(manager, issueId) === null) throw issueNotFound();
    }
  }

  /**
   * The insert, then the blocked issue's marker bump when the blocking side is also linked (both
   * happen in this one transaction, `sync.md#push-local-edge-github`). A duplicate pair is
   * classified into the documented `409`.
   * @param {EntityManager} manager - The transaction's manager.
   * @param {Issue} issue - The blocked issue.
   * @param {number} blockingIssueId - The blocking issue's internal id.
   * @param {string} issueUuid - The blocked issue's public id (for the `409`'s message).
   * @param {BlockedByAddInput} input - The validated input (for the `409`'s `meta`).
   * @returns {Promise<number | null>} The bumped link id, or `null` when none was bumped.
   */
  async #insertAndBump(manager: EntityManager, issue: Issue, blockingIssueId: number, issueUuid: string, input: BlockedByAddInput): Promise<number | null> {
    await this.#lockIssues(manager, issue.id, blockingIssueId);

    try {
      await this.store.insert(manager, { blockedIssueId: issue.id, blockingIssueId, createdAt: stampOf(this.clock) });
    } catch (error) {
      if (duplicateEntryIndex(error) === DEPENDENCY_PAIR_INDEX) throw issueDependencyAlreadyExists(issueUuid, input.blockingIssueId);

      throw error;
    }

    return (await this.markers.hasLink(manager, blockingIssueId)) ? this.markers.upsertForEdit(manager, issue.id, stampOf(this.clock)) : null;
  }

  /**
   * Runs the sync trigger for a bumped marker, mirroring `IssuesService`'s own after-commit hook.
   * A failure is logged with the link id only (never content) and never fails the request.
   * @param {number | null} linkId - The link whose marker was bumped, or `null` when none was.
   * @returns {void}
   */
  #afterCommit(linkId: number | null): void {
    if (linkId === null) return;

    try {
      this.syncTrigger.afterCommit([linkId]);
    } catch (error) {
      this.logger.error('dependency sync trigger failed', {
        context: 'IssueDependenciesService',
        linkIds: [linkId],
        errorClass: error instanceof Error ? error.constructor.name : typeof error,
      });
    }
  }
}

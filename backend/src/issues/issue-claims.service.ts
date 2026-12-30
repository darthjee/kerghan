import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import type { Issue } from './entities/issue.entity.js';
import { issueClaimMismatch, issueNotClaimed } from './issue-claim-http-errors.js';
import { IssueClaimStore } from './issue-claim-store.js';
import { IssueEditRateLimiter } from './issue-edit-rate-limiter.js';
import { issueEditRateLimited } from './issue-http-errors.js';
import { IssuePresenter } from './issue-presenter.js';
import type { IssueResponse } from './issue-response.js';
import { IssuesAccess } from './issues-access.js';
import { stampOf } from './timestamps.js';
import type { ReleaseClaimInput, RenewClaimInput, RenewClaimResponse } from './types/issues-api.types.js';
import { Clock } from '../core/clock.js';

/**
 * Release and renewal of a claim (`docs/agents/specs/next-workable-issue/next-issue.md#claims`).
 * Both lock the issue, write no marker and leave its `updated_at` alone, and count in the
 * `ISSUE_EDIT_RATE_LIMITED` window (weight 1).
 */
@Injectable()
export class IssueClaimsService {
  /**
   * @param {IssuesAccess} access - The single "this user's live project/issue, or 404" check.
   * @param {IssueClaimStore} claims - The claim reads and writes.
   * @param {IssuePresenter} presenter - Builds the released issue's object.
   * @param {IssueEditRateLimiter} limiter - The shared per-user edit window.
   * @param {DataSource} dataSource - Opens the transactions.
   * @param {Clock} clock - The time source.
   */
  constructor(
    private readonly access: IssuesAccess,
    private readonly claims: IssueClaimStore,
    private readonly presenter: IssuePresenter,
    private readonly limiter: IssueEditRateLimiter,
    private readonly dataSource: DataSource,
    private readonly clock: Clock,
  ) {}

  /**
   * Ends the issue's claim.
   * @param {number} userId - The session's user.
   * @param {string} projectUuid - The project's public id.
   * @param {string} issueUuid - The issue's public id.
   * @param {ReleaseClaimInput} input - The claim id, `null` to release whatever claim there is.
   * @returns {Promise<IssueResponse>} The issue object.
   * @throws {HttpException} `ISSUE_EDIT_RATE_LIMITED`, `ISSUE_NOT_CLAIMED` or `ISSUE_CLAIM_MISMATCH`.
   * @throws {NotFoundException} `NOT_FOUND` for a missing project or issue.
   */
  async release(userId: number, projectUuid: string, issueUuid: string, input: ReleaseClaimInput): Promise<IssueResponse> {
    this.#consumeRateLimit(userId);

    const issue = await this.dataSource.transaction('READ COMMITTED', async (manager) => {
      const claimed = await this.#lockClaimed(manager, userId, projectUuid, issueUuid, input.claimId);

      await this.claims.deleteForIssues(manager, [claimed.issue.id]);

      return claimed.issue;
    });

    return this.presenter.present(issue);
  }

  /**
   * Sets the claim's expiry to now plus the lease.
   * @param {number} userId - The session's user.
   * @param {string} projectUuid - The project's public id.
   * @param {string} issueUuid - The issue's public id.
   * @param {RenewClaimInput} input - The claim id and the lease.
   * @returns {Promise<RenewClaimResponse>} `{ claim: { id, expiresAt } }`.
   * @throws {HttpException} `ISSUE_EDIT_RATE_LIMITED`, `ISSUE_NOT_CLAIMED` or `ISSUE_CLAIM_MISMATCH`.
   * @throws {NotFoundException} `NOT_FOUND` for a missing project or issue.
   */
  async renew(userId: number, projectUuid: string, issueUuid: string, input: RenewClaimInput): Promise<RenewClaimResponse> {
    this.#consumeRateLimit(userId);

    return this.dataSource.transaction('READ COMMITTED', async (manager) => {
      const { issue, claimId } = await this.#lockClaimed(manager, userId, projectUuid, issueUuid, input.claimId);
      const expiresAt = new Date(stampOf(this.clock).getTime() + input.leaseSeconds * 1000);

      await this.claims.extend(manager, issue.id, expiresAt);

      return { claim: { id: claimId, expiresAt: expiresAt.toISOString() } };
    });
  }

  /**
   * Locks the issue of a live project and checks its unexpired claim.
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} userId - The session's user.
   * @param {string} projectUuid - The project's public id.
   * @param {string} issueUuid - The issue's public id.
   * @param {string | null} claimId - The claim the caller names, `null` for any.
   * @returns {Promise<{ issue: Issue, claimId: string }>} The locked issue and its claim's id.
   * @throws {ConflictException} `ISSUE_NOT_CLAIMED` or `ISSUE_CLAIM_MISMATCH`.
   */
  async #lockClaimed(
    manager: EntityManager,
    userId: number,
    projectUuid: string,
    issueUuid: string,
    claimId: string | null,
  ): Promise<{ issue: Issue; claimId: string }> {
    const project = await this.access.findLiveProject(userId, projectUuid, manager);
    const issue = await this.access.findIssueInProject(project, issueUuid, manager, { lock: true });
    const claim = (await this.claims.activeForIssues([issue.id], manager)).get(issue.id);

    if (claim === undefined) throw issueNotClaimed();
    if (claimId !== null && claim.uuid !== claimId) throw issueClaimMismatch();

    return { issue, claimId: claim.uuid };
  }

  /**
   * @param {number} userId - The session's user.
   * @returns {void}
   * @throws {HttpException} `ISSUE_EDIT_RATE_LIMITED` (429) when the user's window is full.
   */
  #consumeRateLimit(userId: number): void {
    const decision = this.limiter.consume(userId, 1);

    if (!decision.allowed) throw issueEditRateLimited(Math.ceil(decision.retryAfterMs / 1000));
  }
}

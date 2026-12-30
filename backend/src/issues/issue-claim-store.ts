import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThan, type EntityManager, type Repository } from 'typeorm';
import { IssueClaim } from './entities/issue-claim.entity.js';
import { Clock } from '../core/clock.js';

// Named SQL constants only (docs/agents/modules/issues/security.md#review-checklist, item 7).
const PROJECT_ISSUE_IDS = 'SELECT id FROM issues WHERE project_id = ?';
const USER_PROJECT_IDS = 'SELECT id FROM issues_projects WHERE user_id = ?';
const USER_ISSUE_IDS = `SELECT id FROM issues WHERE project_id IN (${USER_PROJECT_IDS})`;

/** The values of a new claim. */
export interface NewClaim {
  /** The public claim id. */
  uuid: string;
  issueId: number;
  expiresAt: Date;
  createdAt: Date;
}

/**
 * The reads and writes of `issues_claims`
 * (`docs/agents/specs/next-workable-issue/next-issue.md#claims`). An active claim is one whose
 * `expires_at` is after the injected `Clock`'s now. Every write runs in the caller's transaction,
 * under the lock of the issue (or of the project, for a cascade). Claim ids are never logged.
 */
@Injectable()
export class IssueClaimStore {
  /**
   * @param {Repository<IssueClaim>} claims - The default-connection claim repository.
   * @param {Clock} clock - Decides which claims expired.
   */
  constructor(
    @InjectRepository(IssueClaim) private readonly claims: Repository<IssueClaim>,
    private readonly clock: Clock,
  ) {}

  /**
   * The unexpired claims of many issues in one query. An issue without one has no entry.
   * @param {number[]} issueIds - The issues' internal ids.
   * @param {EntityManager} [manager] - The transaction manager to read through.
   * @returns {Promise<Map<number, IssueClaim>>} The claims by issue id.
   */
  async activeForIssues(issueIds: number[], manager?: EntityManager): Promise<Map<number, IssueClaim>> {
    if (issueIds.length === 0) return new Map();

    const repository = manager ? manager.getRepository(IssueClaim) : this.claims;
    const rows = await repository.find({ where: { issueId: In(issueIds), expiresAt: MoreThan(this.clock.now()) } });

    return new Map(rows.map((row) => [row.issueId, row]));
  }

  /**
   * Gives the issue a claim, replacing an expired one. The caller holds the issue row lock.
   * @param {EntityManager} manager - The claiming transaction's manager.
   * @param {NewClaim} claim - The new claim.
   * @returns {Promise<void>}
   */
  async replace(manager: EntityManager, claim: NewClaim): Promise<void> {
    await this.deleteForIssues(manager, [claim.issueId]);
    await manager.getRepository(IssueClaim).insert({ ...claim });
  }

  /**
   * Moves the expiry of the issue's claim.
   * @param {EntityManager} manager - The renewing transaction's manager.
   * @param {number} issueId - The issue's internal id.
   * @param {Date} expiresAt - The new expiry.
   * @returns {Promise<void>}
   */
  async extend(manager: EntityManager, issueId: number, expiresAt: Date): Promise<void> {
    await manager.getRepository(IssueClaim).update({ issueId }, { expiresAt });
  }

  /**
   * Deletes the claims of some issues (release, close and issue delete).
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number[]} issueIds - The issues' internal ids.
   * @returns {Promise<void>}
   */
  async deleteForIssues(manager: EntityManager, issueIds: number[]): Promise<void> {
    if (issueIds.length === 0) return;

    await manager.getRepository(IssueClaim).delete({ issueId: In(issueIds) });
  }

  /**
   * The project-delete cascade; runs before the issues are deleted.
   * @param {EntityManager} manager - The deleting transaction's manager.
   * @param {number} projectId - The project's internal id.
   * @returns {Promise<void>}
   */
  async deleteForProjectIssues(manager: EntityManager, projectId: number): Promise<void> {
    await manager.query(`DELETE FROM issues_claims WHERE issue_id IN (${PROJECT_ISSUE_IDS})`, [projectId]);
  }

  /**
   * The `user.deleted` cascade; runs before the issues are deleted.
   * @param {EntityManager} manager - The cleanup transaction's manager.
   * @param {number} userId - The user.
   * @returns {Promise<void>}
   */
  async deleteForUserIssues(manager: EntityManager, userId: number): Promise<void> {
    await manager.query(`DELETE FROM issues_claims WHERE issue_id IN (${USER_ISSUE_IDS})`, [userId]);
  }
}

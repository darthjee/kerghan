import { Injectable } from '@nestjs/common';
import type { EntityManager, SelectQueryBuilder } from 'typeorm';
import { IssueGithubLink } from './entities/issue-github-link.entity.js';
import { Issue } from './entities/issue.entity.js';

// Named SQL constants only (docs/agents/modules/issues/security.md#review-checklist, item 7).
const BLOCKED = 'EXISTS (SELECT 1 FROM issues_dependencies dependency '
  + 'INNER JOIN issues blocker ON blocker.id = dependency.blocking_issue_id '
  + "WHERE dependency.blocked_issue_id = issue.id AND blocker.state = 'open')";
const CLAIMED = 'EXISTS (SELECT 1 FROM issues_claims held WHERE held.issue_id = issue.id AND held.expires_at > :now)';
const HAS_EVERY_LABEL = '(SELECT COUNT(*) FROM issues_labels wanted '
  + 'WHERE wanted.issue_id = issue.id AND wanted.name_key IN (:...wantedKeys)) = :wantedCount';
const HAS_NO_EXCLUDED_LABEL = 'NOT EXISTS (SELECT 1 FROM issues_labels excluded '
  + 'WHERE excluded.issue_id = issue.id AND excluded.name_key IN (:...excludedKeys))';
/** The position (from 1) of the earliest priority label the issue has. */
const PRIORITY = 'COALESCE((SELECT MIN(FIELD(ranked.name_key, :...priorityKeys)) FROM issues_labels ranked '
  + 'WHERE ranked.issue_id = issue.id AND ranked.name_key IN (:...priorityKeys)), :unranked)';

/** What makes an issue a candidate, and when its claims are read. Labels are given as `labelKey`s. */
export interface NextCriteria {
  projectId: number;
  labelKeys: string[];
  excludedKeys: string[];
  /** In priority order. */
  priorityKeys: string[];
  /** The descendants of the `epic`, or `null` without one. */
  epicIssueIds: number[] | null;
  /** The instant claims are compared with. */
  now: Date;
}

/** The candidates left out of the answer. */
export interface LeftOutCounts {
  blockedCount: number;
  /** Claimed and not blocked. */
  claimedCount: number;
}

/**
 * The reads of `next.json` (`docs/agents/specs/next-workable-issue/next-issue.md`): the filters, the
 * counts and the ordering over one project's open issues. It writes and locks nothing.
 */
@Injectable()
export class IssueNextQuery {
  /**
   * The first workable candidate: by priority label, then linked issues by GitHub number before
   * unlinked ones by creation date, then internal id.
   * @param {EntityManager} manager - The transaction's manager.
   * @param {NextCriteria} criteria - The filters.
   * @param {number} [issueId] - Restricts the answer to this issue, to check it again under its lock.
   * @returns {Promise<number | null>} Its internal id, or `null`.
   */
  async findWorkable(manager: EntityManager, criteria: NextCriteria, issueId?: number): Promise<number | null> {
    const builder = this.#candidates(manager, criteria)
      .andWhere(`NOT ${BLOCKED}`)
      .andWhere(`NOT ${CLAIMED}`)
      .leftJoin(IssueGithubLink, 'link', 'link.issue_id = issue.id')
      .select('issue.id', 'id')
      .addSelect('link.id IS NULL', 'unlinked')
      .addSelect('link.github_number', 'github_order')
      .addSelect('CASE WHEN link.id IS NULL THEN issue.created_at END', 'unlinked_order');

    if (issueId !== undefined) builder.andWhere('issue.id = :issueId', { issueId });

    const row = await this.#ordered(builder, criteria.priorityKeys).limit(1).getRawOne<{ id: number }>();

    return row?.id ?? null;
  }

  /**
   * How many candidates are left out, over all of them.
   * @param {EntityManager} manager - The transaction's manager.
   * @param {NextCriteria} criteria - The filters.
   * @returns {Promise<LeftOutCounts>} A candidate both blocked and claimed counts only as blocked.
   */
  async leftOut(manager: EntityManager, criteria: NextCriteria): Promise<LeftOutCounts> {
    const row = await this.#candidates(manager, criteria)
      .select(`SUM(${BLOCKED})`, 'blocked')
      .addSelect(`SUM(NOT ${BLOCKED} AND ${CLAIMED})`, 'claimed')
      .getRawOne<{ blocked: string | null; claimed: string | null }>();

    return { blockedCount: Number(row?.blocked ?? 0), claimedCount: Number(row?.claimed ?? 0) };
  }

  /**
   * The open issues of the project that pass the label and `epic` filters.
   * @param {EntityManager} manager - The transaction's manager.
   * @param {NextCriteria} criteria - The filters.
   * @returns {SelectQueryBuilder<Issue>} The builder, with `:now` bound.
   */
  #candidates(manager: EntityManager, criteria: NextCriteria): SelectQueryBuilder<Issue> {
    const builder = manager.getRepository(Issue).createQueryBuilder('issue')
      .where('issue.project_id = :projectId', { projectId: criteria.projectId })
      .andWhere("issue.state = 'open'")
      .setParameter('now', criteria.now);

    if (criteria.labelKeys.length > 0) {
      builder.andWhere(HAS_EVERY_LABEL, { wantedKeys: criteria.labelKeys, wantedCount: criteria.labelKeys.length });
    }

    if (criteria.excludedKeys.length > 0) builder.andWhere(HAS_NO_EXCLUDED_LABEL, { excludedKeys: criteria.excludedKeys });

    if (criteria.epicIssueIds !== null) {
      // No issue has id 0: an epic without descendants matches nothing.
      builder.andWhere('issue.id IN (:...epicIds)', { epicIds: [0, ...criteria.epicIssueIds] });
    }

    return builder;
  }

  /**
   * @param {SelectQueryBuilder<Issue>} builder - The builder, with the ordering columns selected.
   * @param {string[]} priorityKeys - The priority labels, in order.
   * @returns {SelectQueryBuilder<Issue>} The builder, ordered.
   */
  #ordered(builder: SelectQueryBuilder<Issue>, priorityKeys: string[]): SelectQueryBuilder<Issue> {
    if (priorityKeys.length > 0) {
      builder
        .addSelect(PRIORITY, 'priority_order')
        .setParameters({ priorityKeys, unranked: priorityKeys.length + 1 })
        .orderBy('priority_order', 'ASC');
    }

    return builder
      .addOrderBy('unlinked', 'ASC')
      .addOrderBy('github_order', 'ASC')
      .addOrderBy('unlinked_order', 'ASC')
      .addOrderBy('issue.id', 'ASC');
  }
}

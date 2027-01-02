import { Injectable } from '@nestjs/common';
import type { EntityManager, SelectQueryBuilder } from 'typeorm';
import { IssueGithubLink } from './entities/issue-github-link.entity.js';
import { IssueQueueEntry } from './entities/issue-queue-entry.entity.js';
import { Issue } from './entities/issue.entity.js';
import { IssuesAccess } from './issues-access.js';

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

/** The queue's order, the only one of the queue scope. */
const QUEUE_ORDER = 'entry.position';
/** Reads the entries first and each issue by primary key, so the queue bounds the work. */
const FROM_QUEUE = 'JOIN_PREFIX(entry, issue)';
/** The same, walking (`queue_id`, `position`), so the first workable entry ends the read. */
const IN_QUEUE_ORDER = `${FROM_QUEUE} INDEX(entry idx_issues_queue_entries_queue_id_position)`;

/** The issues of one project, already resolved among the caller's. */
export interface ProjectScope {
  projectId: number;
}

/** The issues of one of the caller's queues. */
export interface QueueScope {
  userId: number;
  queueId: number;
  /** The only projects whose issues may be answered, or `null` for any live project of the user. */
  projectIds: number[] | null;
}

/** Where the candidates come from. */
export type NextScope = ProjectScope | QueueScope;

/** What makes an issue a candidate, and when its claims are read. Labels are given as `labelKey`s. */
export interface NextCriteria {
  scope: NextScope;
  labelKeys: string[];
  excludedKeys: string[];
  /** In priority order. The queue scope ignores it. */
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
 * The reads of `next.json` (`docs/agents/backend/routes/issues/next-issue.md`): the filters, the
 * counts and the ordering over the open issues of one project or of one queue
 * (`docs/agents/specs/issue-queues/next-issue.md`). It writes and locks nothing.
 */
@Injectable()
export class IssueNextQuery {
  /**
   * @param {IssuesAccess} access - Scopes a queue's issues to the caller's live projects.
   */
  constructor(private readonly access: IssuesAccess) {}

  /**
   * The first workable candidate. Of a queue: the first by position. Of a project: by priority
   * label, then linked issues by GitHub number before unlinked ones by creation date, then
   * internal id.
   * @param {EntityManager} manager - The transaction's manager.
   * @param {NextCriteria} criteria - The filters.
   * @param {number} [issueId] - Restricts the answer to this issue, to check it again under its lock.
   * @returns {Promise<number | null>} Its internal id, or `null`.
   */
  async findWorkable(manager: EntityManager, criteria: NextCriteria, issueId?: number): Promise<number | null> {
    const builder = this.#candidates(manager, criteria)
      .andWhere(`NOT ${BLOCKED}`)
      .andWhere(`NOT ${CLAIMED}`)
      // A recheck of one issue reads its entry by (`queue_id`, `issue_id`) instead.
      .select(this.#hinted('issue.id', criteria.scope, issueId === undefined ? IN_QUEUE_ORDER : null), 'id');

    if (issueId !== undefined) builder.andWhere('issue.id = :issueId', { issueId });

    const row = await this.#ordered(builder, criteria).limit(1).getRawOne<{ id: number }>();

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
      .select(this.#hinted(`SUM(${BLOCKED})`, criteria.scope, FROM_QUEUE), 'blocked')
      .addSelect(`SUM(NOT ${BLOCKED} AND ${CLAIMED})`, 'claimed')
      .getRawOne<{ blocked: string | null; claimed: string | null }>();

    return { blockedCount: Number(row?.blocked ?? 0), claimedCount: Number(row?.claimed ?? 0) };
  }

  /**
   * The open issues of the scope that pass the label and `epic` filters. Every condition is added
   * with `andWhere`, since `where` would replace the queue scope's owner predicate.
   * @param {EntityManager} manager - The transaction's manager.
   * @param {NextCriteria} criteria - The filters.
   * @returns {SelectQueryBuilder<Issue>} The builder, with `:now` bound.
   */
  #candidates(manager: EntityManager, criteria: NextCriteria): SelectQueryBuilder<Issue> {
    const builder = this.#scoped(manager, criteria.scope)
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
   * @param {string} selection - The first selected column, which carries the optimizer hints.
   * @param {NextScope} scope - The project or the queue.
   * @param {string | null} hints - The queue scope's join hints, or `null` for none.
   * @returns {string} The column, hinted for a queue.
   */
  #hinted(selection: string, scope: NextScope, hints: string | null): string {
    return 'projectId' in scope || hints === null ? selection : `/*+ ${hints} */ ${selection}`;
  }

  /**
   * @param {EntityManager} manager - The transaction's manager.
   * @param {NextScope} scope - The project or the queue.
   * @returns {SelectQueryBuilder<Issue>} Every issue of the scope, as `issue` (and `entry` for a queue).
   */
  #scoped(manager: EntityManager, scope: NextScope): SelectQueryBuilder<Issue> {
    if ('projectId' in scope) {
      return manager.getRepository(Issue).createQueryBuilder('issue')
        .andWhere('issue.project_id = :projectId', { projectId: scope.projectId });
    }

    const builder = this.access.ownIssuesQuery(scope.userId, manager)
      .innerJoin(IssueQueueEntry, 'entry', 'entry.issue_id = issue.id')
      .andWhere('entry.queue_id = :queueId', { queueId: scope.queueId });

    // No project has id 0: an empty list matches nothing.
    if (scope.projectIds !== null) {
      builder.andWhere('issue.project_id IN (:...projectIds)', { projectIds: [0, ...scope.projectIds] });
    }

    return builder;
  }

  /**
   * @param {SelectQueryBuilder<Issue>} builder - The builder of the workable candidates.
   * @param {NextCriteria} criteria - The scope and priority labels.
   * @returns {SelectQueryBuilder<Issue>} The builder, ordered.
   */
  #ordered(builder: SelectQueryBuilder<Issue>, criteria: NextCriteria): SelectQueryBuilder<Issue> {
    if (!('projectId' in criteria.scope)) return builder.orderBy(QUEUE_ORDER, 'ASC');

    const { priorityKeys } = criteria;

    builder
      .leftJoin(IssueGithubLink, 'link', 'link.issue_id = issue.id')
      .addSelect('link.id IS NULL', 'unlinked')
      .addSelect('link.github_number', 'github_order')
      .addSelect('CASE WHEN link.id IS NULL THEN issue.created_at END', 'unlinked_order');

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

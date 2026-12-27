import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import {
  issueParentAlreadySet,
  issueParentCycle,
  issueParentDepthExceeded,
  issueSubIssuesLimitReached,
} from './issue-sub-issue-http-errors.js';
import { IssueSubIssueStore } from './issue-sub-issue-store.js';

/** GitHub's limit of direct sub-issues per parent. */
export const MAX_SUB_ISSUES = 100;
/** GitHub's limit of nested levels: the most ancestors an issue may have. */
export const MAX_ANCESTORS = 8;

/**
 * The rules of a relationship set by a user (`docs/agents/specs/next-workable-issue/sub-issues.md#cycles-and-limits`).
 * A pull applies the cycle rule only.
 */
@Injectable()
export class IssueParentRules {
  /**
   * @param {IssueSubIssueStore} store - The hierarchy walks.
   */
  constructor(private readonly store: IssueSubIssueStore) {}

  /**
   * Checks, in the documented order: an existing parent, a cycle, the depth and the count.
   * @param {EntityManager} manager - The transaction's manager, holding the user's project locks.
   * @param {number} childIssueId - The sub-issue.
   * @param {number} parentIssueId - The new parent.
   * @returns {Promise<void>}
   * @throws {HttpException} The matching code of `sub-issues.md#errors`.
   */
  async assertAttachable(manager: EntityManager, childIssueId: number, parentIssueId: number): Promise<void> {
    if (await this.store.findByChild(manager, childIssueId, { lock: true }) !== null) throw issueParentAlreadySet();

    const ancestors = await this.store.ancestorIds(manager, parentIssueId);

    if (ancestors.includes(childIssueId)) throw issueParentCycle();

    // The deepest issue of the attached subtree gets the parent, its ancestors and the levels above it.
    const deepest = ancestors.length + 1 + await this.store.subtreeHeight(manager, childIssueId);

    if (deepest > MAX_ANCESTORS) throw issueParentDepthExceeded();
    if (await this.store.countChildren(manager, parentIssueId) >= MAX_SUB_ISSUES) throw issueSubIssuesLimitReached();
  }
}

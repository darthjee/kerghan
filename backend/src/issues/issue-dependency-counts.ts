import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { IssueDependency } from './entities/issue-dependency.entity.js';

/** The additive dependency counts of an issue object (`data-model.md#issues_dependencies`, `dependencies.md`). */
export interface DependencyCounts {
  blockedByCount: number;
  blockingCount: number;
}

const ZERO_COUNTS: DependencyCounts = { blockedByCount: 0, blockingCount: 0 };

/**
 * The `blockedByCount`/`blockingCount` of every existing issue response
 * (`docs/agents/modules/issues/data-model.md#issues_dependencies`), computed from `issues_dependencies` at read
 * time: no stored column, no cache. Both counts for a page are read in exactly two grouped
 * queries, never one per issue.
 */
@Injectable()
export class IssueDependencyCounts {
  /**
   * @param {Repository<IssueDependency>} dependencies - The default-connection repository.
   */
  constructor(@InjectRepository(IssueDependency) private readonly dependencies: Repository<IssueDependency>) {}

  /**
   * The counts of a whole page or a single issue, in two grouped queries (never one per issue);
   * an empty input runs none. An issue absent from either result reads `0`.
   * @param {number[]} issueIds - The internal ids of the issues being presented.
   * @returns {Promise<Map<number, DependencyCounts>>} The counts of every given id.
   */
  async forIssues(issueIds: number[]): Promise<Map<number, DependencyCounts>> {
    const counts = new Map<number, DependencyCounts>(issueIds.map((id) => [id, { ...ZERO_COUNTS }]));

    if (issueIds.length === 0) return counts;

    const [blockedBy, blocking] = await Promise.all([
      this.#group('blocked_issue_id', issueIds),
      this.#group('blocking_issue_id', issueIds),
    ]);

    for (const [id, total] of blockedBy) counts.get(id)!.blockedByCount = total;
    for (const [id, total] of blocking) counts.get(id)!.blockingCount = total;

    return counts;
  }

  /**
   * The counts of a single issue.
   * @param {number} issueId - The issue's internal id.
   * @returns {Promise<DependencyCounts>} Its `blockedByCount`/`blockingCount`.
   */
  async forIssue(issueId: number): Promise<DependencyCounts> {
    return (await this.forIssues([issueId])).get(issueId) ?? { ...ZERO_COUNTS };
  }

  /**
   * @param {'blocked_issue_id' | 'blocking_issue_id'} column - Which side to group by.
   * @param {number[]} issueIds - The internal ids of the issues.
   * @returns {Promise<Map<number, number>>} The row count of every id that has at least one.
   */
  async #group(column: 'blocked_issue_id' | 'blocking_issue_id', issueIds: number[]): Promise<Map<number, number>> {
    const rows: Array<{ issueId: number; total: string | number }> = await this.dependencies
      .createQueryBuilder('dependency')
      .select(`dependency.${column}`, 'issueId')
      .addSelect('COUNT(*)', 'total')
      .where(`dependency.${column} IN (:...issueIds)`, { issueIds })
      .groupBy(`dependency.${column}`)
      .getRawMany();

    return new Map(rows.map((row) => [Number(row.issueId), Number(row.total)]));
  }
}

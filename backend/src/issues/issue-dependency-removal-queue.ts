import { Injectable } from '@nestjs/common';

/**
 * The in-memory, best-effort queue of "blocked by" removals still owed a `DELETE` on GitHub
 * (`docs/agents/specs/issue-dependencies/sync.md#push-local-edge-github`): once a dependency row
 * is deleted locally, nothing on the row itself can carry "what to remove" any more, so the pair
 * is held here until a reconcile of the blocked issue's link gets it through, or gives up on its last
 * attempt. The pull never recreates an edge whose removal is still queued.
 * Per process and lost on restart, like the module's other in-memory state (the per-link dedupe,
 * the rate-limit pauses): a removal that is lost is simply never retried, which is the "best
 * effort" the spec describes, not a guaranteed, retried push like a create.
 */
@Injectable()
export class IssueDependencyRemovalQueue {
  readonly #pending = new Map<number, Set<number>>();

  /**
   * Queues a removal.
   * @param {number} blockedIssueId - The blocked issue's internal id.
   * @param {number} blockingIssueId - The blocking issue's internal id.
   * @returns {void}
   */
  enqueue(blockedIssueId: number, blockingIssueId: number): void {
    const set = this.#pending.get(blockedIssueId) ?? new Set<number>();

    set.add(blockingIssueId);
    this.#pending.set(blockedIssueId, set);
  }

  /**
   * The blocking issue ids still queued for a blocked issue; reading removes nothing.
   * @param {number} blockedIssueId - The blocked issue's internal id.
   * @returns {number[]} The blocking issue ids, insertion order; empty when none are queued.
   */
  pending(blockedIssueId: number): number[] {
    return [...this.#pending.get(blockedIssueId) ?? []];
  }

  /**
   * @param {number} blockedIssueId - The blocked issue's internal id.
   * @param {number} blockingIssueId - The blocking issue's internal id.
   * @returns {boolean} Whether that removal is still queued.
   */
  has(blockedIssueId: number, blockingIssueId: number): boolean {
    return this.#pending.get(blockedIssueId)?.has(blockingIssueId) ?? false;
  }

  /**
   * Forgets every queued removal where the issue is either side (it was unlinked: a later link
   * may be to another GitHub issue, which a stale removal must not touch).
   * @param {number} issueId - The issue's internal id.
   * @returns {void}
   */
  discardForIssue(issueId: number): void {
    this.#pending.delete(issueId);

    for (const blockedIssueId of [...this.#pending.keys()]) this.discard(blockedIssueId, issueId);
  }

  /**
   * Forgets one queued removal (done, given up, or superseded by the pair being added again).
   * @param {number} blockedIssueId - The blocked issue's internal id.
   * @param {number} blockingIssueId - The blocking issue's internal id.
   * @returns {void}
   */
  discard(blockedIssueId: number, blockingIssueId: number): void {
    const set = this.#pending.get(blockedIssueId);

    set?.delete(blockingIssueId);

    if (set?.size === 0) this.#pending.delete(blockedIssueId);
  }
}

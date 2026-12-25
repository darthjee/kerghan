import { Injectable } from '@nestjs/common';

/**
 * The in-memory, best-effort queue of "blocked by" removals still owed a `DELETE` on GitHub
 * (`docs/agents/specs/issue-dependencies/sync.md#push-local-edge-github`): once a dependency row
 * is deleted locally, nothing on the row itself can carry "what to remove" any more, so the pair
 * is held here only until the next reconcile of the blocked issue's link drains and attempts it.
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
   * Takes and clears every blocking issue id queued for a blocked issue.
   * @param {number} blockedIssueId - The blocked issue's internal id.
   * @returns {number[]} The blocking issue ids, insertion order; empty when none are queued.
   */
  drain(blockedIssueId: number): number[] {
    const set = this.#pending.get(blockedIssueId);

    this.#pending.delete(blockedIssueId);

    return set === undefined ? [] : [...set];
  }
}

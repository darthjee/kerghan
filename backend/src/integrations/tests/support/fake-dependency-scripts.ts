import type { DependencyCase } from './github-issue-builders.js';
import type {
  AddLabelsResult,
  BlockedByResult,
  DependencyWriteResult,
  ParentIssueResult,
  RemoveLabelResult,
  SubIssueWriteResult,
} from '../../github/github-issue-results.js';

/** The dependency, sub-issue and label operations, scripted separately from the shared `GithubCase` slots. */
export type DependencyOperation = 'getBlockedBy' | 'addBlockedBy' | 'removeBlockedBy' | 'addLabels' | 'removeLabel'
  | 'getParentIssue' | 'addSubIssue' | 'removeSubIssue';

/** A scripted answer of a dependency operation: `getBlockedBy`'s or a write's typed result. */
export type DependencyAnswer =
  | BlockedByResult
  | DependencyWriteResult
  | AddLabelsResult
  | RemoveLabelResult
  | ParentIssueResult
  | SubIssueWriteResult;

/** A scripted dependency answer: a builder case, or a typed result. */
export type DependencyScript = DependencyAnswer | DependencyCase<DependencyAnswer>;

/**
 * The dependency slots of `FakeIntegrationsGithubService`, keyed by
 * `(integrationId, operation, blocked issue number)`.
 */
export class FakeDependencyScripts {
  readonly #scripts = new Map<string, DependencyScript[]>();

  /**
   * Scripts the answers of one slot, used in order (the last one sticks).
   * @param {number} integrationId - The integration.
   * @param {DependencyOperation} operation - The operation.
   * @param {number} number - The blocked issue's number.
   * @param {DependencyScript[]} answers - The answers.
   * @returns {void}
   */
  set(integrationId: number, operation: DependencyOperation, number: number, answers: DependencyScript[]): void {
    this.#scripts.set(slotKey(integrationId, operation, number), [...answers]);
  }

  /**
   * @param {number} integrationId - The integration.
   * @param {DependencyOperation} operation - The operation.
   * @param {number} number - The blocked issue's number.
   * @returns {DependencyAnswer} The next scripted answer of the slot.
   * @throws {Error} For an unscripted call.
   */
  next(integrationId: number, operation: DependencyOperation, number: number): DependencyAnswer {
    const queue = this.#scripts.get(slotKey(integrationId, operation, number));

    if (queue === undefined || queue.length === 0) {
      throw new Error(`FakeIntegrationsGithubService: unscripted ${operation}(${integrationId}, ${number})`);
    }

    const answer = queue.length > 1 ? queue.shift() as DependencyScript : queue[0];

    return 'result' in answer ? answer.result : answer;
  }
}

/**
 * @param {number} integrationId - The integration.
 * @param {DependencyOperation} operation - The operation.
 * @param {number} number - The blocked issue's number.
 * @returns {string} The slot key.
 */
function slotKey(integrationId: number, operation: DependencyOperation, number: number): string {
  return `${integrationId}|${operation}|${number}`;
}

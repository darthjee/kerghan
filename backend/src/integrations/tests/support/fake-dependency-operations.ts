import { type DependencyOperation, type DependencyScript, FakeDependencyScripts } from './fake-dependency-scripts.js';
import type { FakeCall } from './fake-github-slots.js';
import { isAddressableLabel } from '../../../core/label-key.js';
import type {
  AddLabelsResult,
  BlockedByResult,
  DependencyWriteResult,
  GithubIssueRepo,
  ParentIssueResult,
  RemoveLabelResult,
  SubIssueWriteResult,
} from '../../github/github-issue-results.js';
import { assertLabelNames } from '../../github/integrations-github-issue-writer.service.js';

/**
 * The "blocked by", sub-issue and label operations of `FakeIntegrationsGithubService`, and the call log every
 * operation shares. Their typed results do not fit the shared `GithubCase` system, so they are
 * scripted through `scriptDependency`.
 */
export class FakeDependencyOperations {
  readonly calls: FakeCall[] = [];
  readonly #dependencies = new FakeDependencyScripts();

  /**
   * Scripts the answers of one dependency slot.
   * @param {number} integrationId - The integration.
   * @param {DependencyOperation} operation - `getBlockedBy`, `addBlockedBy` or `removeBlockedBy`.
   * @param {number} number - The blocked issue's number.
   * @param {...DependencyScript} answers - Builder cases or typed results, used in order (the last one sticks).
   * @returns {this} The fake.
   */
  scriptDependency(integrationId: number, operation: DependencyOperation, number: number, ...answers: DependencyScript[]): this {
    this.#dependencies.set(integrationId, operation, number, answers);
    return this;
  }

  /**
   * `GET /repos/{owner}/{name}/issues/{number}/dependencies/blocked_by`.
   * @param {number} userId - The owner's id.
   * @param {number} integrationId - The internal `integrations.id`.
   * @param {GithubIssueRepo} repo - The blocked issue's repository.
   * @param {number} number - The blocked issue's number.
   * @returns {Promise<BlockedByResult>} The scripted answer.
   */
  getBlockedBy(userId: number, integrationId: number, repo: GithubIssueRepo, number: number): Promise<BlockedByResult> {
    this.calls.push({ operation: 'getBlockedBy', userId, integrationId, repo: { ...repo }, number });
    return Promise.resolve(this.#dependencies.next(integrationId, 'getBlockedBy', number) as BlockedByResult);
  }

  /**
   * `POST .../dependencies/blocked_by`.
   * @param {number} userId - The owner's id.
   * @param {number} integrationId - The internal `integrations.id`.
   * @param {GithubIssueRepo} repo - The blocked issue's repository.
   * @param {number} number - The blocked issue's number.
   * @param {number} blockingGithubIssueId - The blocking issue's global id.
   * @returns {Promise<DependencyWriteResult>} The scripted answer.
   */
  addBlockedBy(
    userId: number,
    integrationId: number,
    repo: GithubIssueRepo,
    number: number,
    blockingGithubIssueId: number,
  ): Promise<DependencyWriteResult> {
    this.calls.push({ operation: 'addBlockedBy', userId, integrationId, repo: { ...repo }, number, blockingGithubIssueId });
    return Promise.resolve(this.#dependencies.next(integrationId, 'addBlockedBy', number) as DependencyWriteResult);
  }

  /**
   * `DELETE .../dependencies/blocked_by/{issue_id}`.
   * @param {number} userId - The owner's id.
   * @param {number} integrationId - The internal `integrations.id`.
   * @param {GithubIssueRepo} repo - The blocked issue's repository.
   * @param {number} number - The blocked issue's number.
   * @param {number} blockingGithubIssueId - The blocking issue's global id.
   * @returns {Promise<DependencyWriteResult>} The scripted answer.
   */
  removeBlockedBy(
    userId: number,
    integrationId: number,
    repo: GithubIssueRepo,
    number: number,
    blockingGithubIssueId: number,
  ): Promise<DependencyWriteResult> {
    this.calls.push({ operation: 'removeBlockedBy', userId, integrationId, repo: { ...repo }, number, blockingGithubIssueId });
    return Promise.resolve(this.#dependencies.next(integrationId, 'removeBlockedBy', number) as DependencyWriteResult);
  }

  /**
   * `GET /repos/{owner}/{name}/issues/{number}/parent`.
   * @param {number} userId - The owner's id.
   * @param {number} integrationId - The internal `integrations.id`.
   * @param {GithubIssueRepo} repo - The sub-issue's repository.
   * @param {number} number - The sub-issue's number.
   * @returns {Promise<ParentIssueResult>} The scripted answer.
   */
  getParentIssue(userId: number, integrationId: number, repo: GithubIssueRepo, number: number): Promise<ParentIssueResult> {
    this.calls.push({ operation: 'getParentIssue', userId, integrationId, repo: { ...repo }, number });
    return Promise.resolve(this.#dependencies.next(integrationId, 'getParentIssue', number) as ParentIssueResult);
  }

  /**
   * `POST .../sub_issues`, on the parent.
   * @param {number} userId - The owner's id.
   * @param {number} integrationId - The internal `integrations.id`.
   * @param {GithubIssueRepo} repo - The parent's repository.
   * @param {number} number - The parent's number.
   * @param {number} subIssueGithubId - The sub-issue's global id.
   * @returns {Promise<SubIssueWriteResult>} The scripted answer.
   */
  addSubIssue(userId: number, integrationId: number, repo: GithubIssueRepo, number: number, subIssueGithubId: number): Promise<SubIssueWriteResult> {
    this.calls.push({ operation: 'addSubIssue', userId, integrationId, repo: { ...repo }, number, subIssueGithubId });
    return Promise.resolve(this.#dependencies.next(integrationId, 'addSubIssue', number) as SubIssueWriteResult);
  }

  /**
   * `DELETE .../sub_issue`, on the parent.
   * @param {number} userId - The owner's id.
   * @param {number} integrationId - The internal `integrations.id`.
   * @param {GithubIssueRepo} repo - The parent's repository.
   * @param {number} number - The parent's number.
   * @param {number} subIssueGithubId - The sub-issue's global id.
   * @returns {Promise<SubIssueWriteResult>} The scripted answer.
   */
  removeSubIssue(userId: number, integrationId: number, repo: GithubIssueRepo, number: number, subIssueGithubId: number): Promise<SubIssueWriteResult> {
    this.calls.push({ operation: 'removeSubIssue', userId, integrationId, repo: { ...repo }, number, subIssueGithubId });
    return Promise.resolve(this.#dependencies.next(integrationId, 'removeSubIssue', number) as SubIssueWriteResult);
  }

  /**
   * `POST .../labels`, validated like the real writer.
   * @param {number} userId - The owner's id.
   * @param {number} integrationId - The internal `integrations.id`.
   * @param {GithubIssueRepo} repo - The repository.
   * @param {number} number - The issue number.
   * @param {string[]} names - The names to add.
   * @returns {Promise<AddLabelsResult>} The scripted answer.
   */
  addLabels(userId: number, integrationId: number, repo: GithubIssueRepo, number: number, names: string[]): Promise<AddLabelsResult> {
    assertLabelNames(names);
    this.calls.push({ operation: 'addLabels', userId, integrationId, repo: { ...repo }, number, labels: [...names] });
    return Promise.resolve(this.#dependencies.next(integrationId, 'addLabels', number) as AddLabelsResult);
  }

  /**
   * `DELETE .../labels/{name}`; like the real writer, an unaddressable name makes no call.
   * @param {number} userId - The owner's id.
   * @param {number} integrationId - The internal `integrations.id`.
   * @param {GithubIssueRepo} repo - The repository.
   * @param {number} number - The issue number.
   * @param {string} name - The label name.
   * @returns {Promise<RemoveLabelResult>} The scripted answer.
   */
  removeLabel(userId: number, integrationId: number, repo: GithubIssueRepo, number: number, name: string): Promise<RemoveLabelResult> {
    assertLabelNames([name]);

    if (!isAddressableLabel(name)) return Promise.resolve({ kind: 'unprocessable' });

    this.calls.push({ operation: 'removeLabel', userId, integrationId, repo: { ...repo }, number, label: name });
    return Promise.resolve(this.#dependencies.next(integrationId, 'removeLabel', number) as RemoveLabelResult);
  }
}

import { type DependencyOperation, type DependencyScript, FakeDependencyScripts } from './fake-dependency-scripts.js';
import { ANY_PAGE, type FakeAnswer, type FakeCall, isCase, slotKey } from './fake-github-slots.js';
import type { GithubOperation, GithubResult } from './github-builders.js';
import { deferred, type Deferred } from './no-network-guard.js';
import type {
  BlockedByResult,
  DependencyWriteResult,
  GithubIssueChanges,
  GithubIssueRepo,
  IssueProbeResult,
  IssueResult,
  IssueUpdateResult,
} from '../../github/github-issue-results.js';
import type { IntegrationRef, RepoPageResult, RepoResult } from '../../github/github-repo-results.js';
import { assertIssueChanges, type IntegrationsGithubIssueWriter } from '../../github/integrations-github-issue-writer.service.js';
import type { IntegrationsGithubService } from '../../github/integrations-github.service.js';

export type { DependencyOperation } from './fake-dependency-scripts.js';
export type { FakeAnswer, FakeCall } from './fake-github-slots.js';

/**
 * A scriptable `IntegrationsGithubService` for the Repositories specs
 * (`docs/agents/modules/repositories.md#repositories-typed-fake`). It answers
 * the exported typed results only and never touches `fetch`.
 *
 * - **Scripting:** `script(integrationId | null, operation, page | '*', ...answers)`;
 *   for `getRepository` the "page" slot is the `githubId`, for `getIssue` and
 *   `updateIssue` it is the issue `number`, and for `probeIssues` it is `0`. Answers are used
 *   in order, the last one sticking. An unscripted call throws.
 * - **Integrations:** `setUsable` / `setIntegrations` set what the two list
 *   operations answer; with no `setIntegrations`, `listIntegrations` answers
 *   the usable list (every integration usable).
 * - **Call log:** `calls` records every call, the list operations included,
 *   so a spec asserts counts, order and "no GitHub call" (`githubCalls()`).
 * - **Deferred answers:** `hold(...)` parks the next call of a slot on a
 *   deferred promise, released by the spec (race specs).
 * - **The writer:** it also implements `updateIssue`, `addBlockedBy` and `removeBlockedBy`, with
 *   the writer's allowlist (the same `TypeError`), so one fake stands in for
 *   `IntegrationsGithubService` and `IntegrationsGithubIssueWriter` (`asWriter()` for Nest
 *   overrides).
 * - **Dependency operations** (`getBlockedBy`/`addBlockedBy`/`removeBlockedBy`) are scripted
 *   through `scriptDependency`, a slot keyed by `(integrationId, operation, number)` separate from
 *   the shared `GithubCase` system (their typed results do not fit `GithubOperation`).
 * - Add's candidate walk runs the shared `walkAddCandidates` over this fake's `getRepository`.
 */
export class FakeIntegrationsGithubService implements Pick<
  IntegrationsGithubService,
  | 'listUsableIntegrations'
  | 'listIntegrations'
  | 'listRepositories'
  | 'listHandleRepositories'
  | 'getRepository'
  | 'getIssue'
  | 'probeIssues'
  | 'getBlockedBy'
> {
  readonly calls: FakeCall[] = [];
  readonly #usable = new Map<number, IntegrationRef[]>();
  readonly #all = new Map<number, IntegrationRef[]>();
  readonly #scripts = new Map<string, FakeAnswer[]>();
  readonly #held = new Map<string, Deferred<FakeAnswer>[]>();
  readonly #dependencies = new FakeDependencyScripts();

  /**
   * Sets what `listUsableIntegrations` answers for a user.
   * @param {number} userId - The user.
   * @param {IntegrationRef[]} refs - The usable integrations, oldest first.
   * @returns {this} The fake.
   */
  setUsable(userId: number, refs: IntegrationRef[]): this {
    this.#usable.set(userId, refs);
    return this;
  }

  /**
   * Sets what `listIntegrations` answers for a user (usable or not, oldest first).
   * @param {number} userId - The user.
   * @param {IntegrationRef[]} refs - Every integration of the user.
   * @returns {this} The fake.
   */
  setIntegrations(userId: number, refs: IntegrationRef[]): this {
    this.#all.set(userId, refs);
    return this;
  }

  /**
   * Scripts the answers of one slot.
   * @param {number | null} integrationId - The integration, or `null` (unauthenticated).
   * @param {GithubOperation} operation - The operation.
   * @param {number | '*'} page - The page (`githubId` for `getRepository`), or `'*'` for any.
   * @param {...FakeAnswer} answers - The answers, used in order (the last one sticks).
   * @returns {this} The fake.
   */
  script(integrationId: number | null, operation: GithubOperation, page: number | '*', ...answers: FakeAnswer[]): this {
    this.#scripts.set(slotKey(integrationId, operation, page), [...answers]);
    return this;
  }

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
   * Parks the next call of a slot until the spec resolves the returned deferred.
   * @param {number | null} integrationId - The integration, or `null`.
   * @param {GithubOperation} operation - The operation.
   * @param {number | '*'} page - The page (`githubId` for `getRepository`), or `'*'`.
   * @returns {Deferred<FakeAnswer>} Resolve it with the answer to release the call.
   */
  hold(integrationId: number | null, operation: GithubOperation, page: number | '*'): Deferred<FakeAnswer> {
    const held = deferred<FakeAnswer>();
    const key = slotKey(integrationId, operation, page);

    this.#held.set(key, [...(this.#held.get(key) ?? []), held]);

    return held;
  }

  /**
   * The logged calls that stand for a GitHub call (every operation but the two list operations),
   * the issue operations included.
   * @returns {FakeCall[]} The calls.
   */
  githubCalls(): FakeCall[] {
    return this.calls.filter((call) => call.operation !== 'listUsableIntegrations' && call.operation !== 'listIntegrations');
  }

  async listUsableIntegrations(userId: number): Promise<IntegrationRef[]> {
    this.calls.push({ operation: 'listUsableIntegrations', userId });
    return [...(this.#usable.get(userId) ?? [])];
  }

  async listIntegrations(userId: number): Promise<IntegrationRef[]> {
    this.calls.push({ operation: 'listIntegrations', userId });
    return [...(this.#all.get(userId) ?? this.#usable.get(userId) ?? [])];
  }

  listRepositories(userId: number, integrationId: number, page: number, etag?: string | null): Promise<RepoPageResult> {
    this.calls.push({ operation: 'listRepositories', userId, integrationId, page, etag: etag ?? null });
    return this.#answer(integrationId, 'listRepositories', page) as Promise<RepoPageResult>;
  }

  listHandleRepositories(
    userId: number,
    integrationId: number | null,
    handle: string,
    page: number,
    etag?: string | null,
  ): Promise<RepoPageResult> {
    this.calls.push({ operation: 'listHandleRepositories', userId, integrationId, handle, page, etag: etag ?? null });
    return this.#answer(integrationId, 'listHandleRepositories', page) as Promise<RepoPageResult>;
  }

  getRepository(userId: number, integrationId: number | null, githubId: number): Promise<RepoResult> {
    this.calls.push({ operation: 'getRepository', userId, integrationId, page: githubId });
    return this.#answer(integrationId, 'getRepository', githubId) as Promise<RepoResult>;
  }

  getIssue(
    userId: number,
    integrationId: number,
    repo: GithubIssueRepo,
    number: number,
    etag?: string | null,
  ): Promise<IssueResult> {
    this.calls.push({ operation: 'getIssue', userId, integrationId, repo: { ...repo }, number, etag: etag ?? null });
    return this.#answer(integrationId, 'getIssue', number) as Promise<IssueResult>;
  }

  probeIssues(userId: number, integrationId: number, repo: GithubIssueRepo): Promise<IssueProbeResult> {
    this.calls.push({ operation: 'probeIssues', userId, integrationId, repo: { ...repo } });
    return this.#answer(integrationId, 'probeIssues', 0) as Promise<IssueProbeResult>;
  }

  /**
   * Validates the diff like the real writer (before anything is logged), then answers.
   * @param {number} userId - The owner's id.
   * @param {number} integrationId - The internal `integrations.id`.
   * @param {GithubIssueRepo} repo - The repository.
   * @param {number} number - The issue number.
   * @param {GithubIssueChanges} changes - The diff.
   * @returns {Promise<IssueUpdateResult>} The scripted answer.
   * @throws {TypeError} Synchronously, as the writer does, for a diff it would refuse.
   */
  updateIssue(
    userId: number,
    integrationId: number,
    repo: GithubIssueRepo,
    number: number,
    changes: GithubIssueChanges,
  ): Promise<IssueUpdateResult> {
    assertIssueChanges(changes);
    this.calls.push({ operation: 'updateIssue', userId, integrationId, repo: { ...repo }, number, changes: { ...changes } });
    return this.#answer(integrationId, 'updateIssue', number) as Promise<IssueUpdateResult>;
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
   * The fake as the writer, for Nest overrides of `IntegrationsGithubIssueWriter`.
   * @returns {Pick<IntegrationsGithubIssueWriter, 'updateIssue' | 'addBlockedBy' | 'removeBlockedBy'>} The writer view.
   */
  asWriter(): Pick<IntegrationsGithubIssueWriter, 'updateIssue' | 'addBlockedBy' | 'removeBlockedBy'> {
    return {
      updateIssue: (...args) => this.updateIssue(...args),
      addBlockedBy: (...args) => this.addBlockedBy(...args),
      removeBlockedBy: (...args) => this.removeBlockedBy(...args),
    };
  }

  async #answer(integrationId: number | null, operation: GithubOperation, page: number): Promise<GithubResult> {
    const held = this.#takeHeld(integrationId, operation, page);
    const answer = held === undefined ? this.#scripted(integrationId, operation, page) : await held.promise;

    return isCase(answer) ? answer.resultFor(operation) : answer;
  }

  #takeHeld(integrationId: number | null, operation: GithubOperation, page: number): Deferred<FakeAnswer> | undefined {
    for (const key of [slotKey(integrationId, operation, page), slotKey(integrationId, operation, ANY_PAGE)]) {
      const queue = this.#held.get(key);

      if (queue !== undefined && queue.length > 0) {
        return queue.shift();
      }
    }

    return undefined;
  }

  #scripted(integrationId: number | null, operation: GithubOperation, page: number): FakeAnswer {
    const queue = this.#scripts.get(slotKey(integrationId, operation, page))
      ?? this.#scripts.get(slotKey(integrationId, operation, ANY_PAGE));

    if (queue === undefined || queue.length === 0) {
      throw new Error(`FakeIntegrationsGithubService: unscripted ${operation}(${String(integrationId)}, ${page})`);
    }

    return queue.length > 1 ? queue.shift() as FakeAnswer : queue[0];
  }
}

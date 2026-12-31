import { Injectable } from '@nestjs/common';
import { isAddressableLabel } from '../../core/label-key.js';
import { GithubAuthenticatedRunner } from '../github-authenticated-runner.js';
import { GithubDependencyClientService } from '../github-dependency-client.service.js';
import { ISSUE_WRITE_PERMISSIONS } from '../github-installation-permissions.js';
import { GithubIssueClientService } from '../github-issue-client.service.js';
import { GithubLabelClientService } from '../github-label-client.service.js';
import { GithubSubIssueClientService } from '../github-sub-issue-client.service.js';
import type {
  AddLabelsResult,
  DependencyWriteResult,
  GithubIssueChanges,
  GithubIssueRepo,
  IssueUpdateResult,
  RemoveLabelResult,
  SubIssueWriteResult,
} from './github-issue-results.js';

// The only fields a write may send.
const CHANGE_FIELDS: ReadonlySet<string> = new Set(['title', 'body', 'state']);

/**
 * The one write the Integrations module makes to GitHub with a user's
 * credential: `PATCH /repos/{owner}/{name}/issues/{number}` with a
 * `title`/`body`/`state` diff (see
 * `docs/agents/modules/issues/security.md#write-access-to-github`).
 *
 * `addBlockedBy`/`removeBlockedBy` (`docs/agents/modules/issues/sync.md#dependencies`) and
 * `addLabels`/`removeLabel` (`docs/agents/modules/integrations/github-service/issues.md#operations`) and
 * `addSubIssue`/`removeSubIssue` (`docs/agents/modules/integrations/github-service/issues.md#operations`)
 * are the only other writes: like `updateIssue`, they are reached only from the issues sync service.
 *
 * These are the only non-`GET` GitHub calls made with a user's credential, and
 * only the issues sync service may inject this writer (#558); a static spec fails when
 * any file outside Integrations does. `IntegrationsGithubService` stays
 * `GET`-only.
 */
@Injectable()
export class IntegrationsGithubIssueWriter {
  /**
   * @param {GithubAuthenticatedRunner} runner - The shared authenticated path.
   * @param {GithubIssueClientService} issueClient - The issue HTTP client.
   * @param {GithubDependencyClientService} dependencyClient - The "blocked by" dependency HTTP client.
   * @param {GithubLabelClientService} labelClient - The issue label HTTP client.
   * @param {GithubSubIssueClientService} subIssueClient - The sub-issue HTTP client.
   */
  constructor(
    private readonly runner: GithubAuthenticatedRunner,
    private readonly issueClient: GithubIssueClientService,
    private readonly dependencyClient: GithubDependencyClientService,
    private readonly labelClient: GithubLabelClientService,
    private readonly subIssueClient: GithubSubIssueClientService,
  ) {}

  /**
   * Updates one GitHub issue with the diff it was given (never a full `PATCH`).
   * A rename redirect is followed once, resending the same body, and reported as `renamedTo`.
   * @param {number} userId - The owner's id.
   * @param {number} integrationId - The internal `integrations.id`.
   * @param {GithubIssueRepo} repo - The repository row's id and names.
   * @param {number} number - The issue number.
   * @param {GithubIssueChanges} changes - The diff: `title`, `body` and `state` only, at least one.
   * @returns {Promise<IssueUpdateResult>} The typed updated issue.
   * @throws {TypeError} Before any load or call, when `changes` holds another field, an invalid value or nothing.
   */
  updateIssue(
    userId: number,
    integrationId: number,
    repo: GithubIssueRepo,
    number: number,
    changes: GithubIssueChanges,
  ): Promise<IssueUpdateResult> {
    assertIssueChanges(changes);

    return this.runner.run<IssueUpdateResult>(userId, integrationId, 'update_issue', ISSUE_WRITE_PERMISSIONS, (token) =>
      this.issueClient.updateIssue(token, repo, number, changes));
  }

  /**
   * Adds a "blocked by" edge on GitHub (`POST .../dependencies/blocked_by`): `number` blocks on
   * `blockingGithubIssueId`. `repo`/`number` are always the **blocked** issue's.
   * @param {number} userId - The owner's id.
   * @param {number} integrationId - The internal `integrations.id`.
   * @param {GithubIssueRepo} repo - The blocked issue's repository.
   * @param {number} number - The blocked issue's number.
   * @param {number} blockingGithubIssueId - The blocking issue's global id.
   * @returns {Promise<DependencyWriteResult>} The typed result.
   */
  addBlockedBy(
    userId: number,
    integrationId: number,
    repo: GithubIssueRepo,
    number: number,
    blockingGithubIssueId: number,
  ): Promise<DependencyWriteResult> {
    return this.runner.run<DependencyWriteResult>(userId, integrationId, 'add_blocked_by', ISSUE_WRITE_PERMISSIONS, (token) =>
      this.dependencyClient.addBlockedBy(token, repo, number, blockingGithubIssueId));
  }

  /**
   * Removes a "blocked by" edge on GitHub (`DELETE .../dependencies/blocked_by/{issue_id}`); a
   * `404` means it is already gone, which the caller treats as success. `repo`/`number` are
   * always the **blocked** issue's.
   * @param {number} userId - The owner's id.
   * @param {number} integrationId - The internal `integrations.id`.
   * @param {GithubIssueRepo} repo - The blocked issue's repository.
   * @param {number} number - The blocked issue's number.
   * @param {number} blockingGithubIssueId - The blocking issue's global id.
   * @returns {Promise<DependencyWriteResult>} The typed result.
   */
  removeBlockedBy(
    userId: number,
    integrationId: number,
    repo: GithubIssueRepo,
    number: number,
    blockingGithubIssueId: number,
  ): Promise<DependencyWriteResult> {
    return this.runner.run<DependencyWriteResult>(userId, integrationId, 'remove_blocked_by', ISSUE_WRITE_PERMISSIONS, (token) =>
      this.dependencyClient.removeBlockedBy(token, repo, number, blockingGithubIssueId));
  }

  /**
   * Makes an issue a sub-issue of `number` (`POST .../sub_issues`, body `{ sub_issue_id }`);
   * `replace_parent` is never sent. `repo`/`number` are always the **parent**'s.
   * @param {number} userId - The owner's id.
   * @param {number} integrationId - The internal `integrations.id`.
   * @param {GithubIssueRepo} repo - The parent's repository.
   * @param {number} number - The parent's number.
   * @param {number} subIssueGithubId - The sub-issue's global id.
   * @returns {Promise<SubIssueWriteResult>} The typed result.
   */
  addSubIssue(userId: number, integrationId: number, repo: GithubIssueRepo, number: number, subIssueGithubId: number): Promise<SubIssueWriteResult> {
    return this.runner.run<SubIssueWriteResult>(userId, integrationId, 'add_sub_issue', ISSUE_WRITE_PERMISSIONS, (token) =>
      this.subIssueClient.addSubIssue(token, repo, number, subIssueGithubId));
  }

  /**
   * Removes a sub-issue from `number` (`DELETE .../sub_issue`, body `{ sub_issue_id }`); a `404`
   * means it is already gone, which the caller treats as success. `repo`/`number` are always the
   * **parent**'s.
   * @param {number} userId - The owner's id.
   * @param {number} integrationId - The internal `integrations.id`.
   * @param {GithubIssueRepo} repo - The parent's repository.
   * @param {number} number - The parent's number.
   * @param {number} subIssueGithubId - The sub-issue's global id.
   * @returns {Promise<SubIssueWriteResult>} The typed result.
   */
  removeSubIssue(userId: number, integrationId: number, repo: GithubIssueRepo, number: number, subIssueGithubId: number): Promise<SubIssueWriteResult> {
    return this.runner.run<SubIssueWriteResult>(userId, integrationId, 'remove_sub_issue', ISSUE_WRITE_PERMISSIONS, (token) =>
      this.subIssueClient.removeSubIssue(token, repo, number, subIssueGithubId));
  }

  /**
   * Adds labels to an issue (`POST .../labels`, body `{ labels }`), never replacing its set.
   * @param {number} userId - The owner's id.
   * @param {number} integrationId - The internal `integrations.id`.
   * @param {GithubIssueRepo} repo - The repository row's id and names.
   * @param {number} number - The issue number.
   * @param {string[]} names - The names to add, at least one.
   * @returns {Promise<AddLabelsResult>} The issue's labels after the write.
   * @throws {TypeError} Before any load or call, for an empty or invalid list.
   */
  addLabels(userId: number, integrationId: number, repo: GithubIssueRepo, number: number, names: string[]): Promise<AddLabelsResult> {
    assertLabelNames(names);

    return this.runner.run<AddLabelsResult>(userId, integrationId, 'add_labels', ISSUE_WRITE_PERMISSIONS, (token) =>
      this.labelClient.addLabels(token, repo, number, names));
  }

  /**
   * Removes one label from an issue (`DELETE .../labels/{name}`). A `404` means it is already off,
   * which the caller treats as success. A name that no URL path segment can carry (`.`, `..`)
   * answers `unprocessable` with no call.
   * @param {number} userId - The owner's id.
   * @param {number} integrationId - The internal `integrations.id`.
   * @param {GithubIssueRepo} repo - The repository row's id and names.
   * @param {number} number - The issue number.
   * @param {string} name - The label's name, as GitHub spells it.
   * @returns {Promise<RemoveLabelResult>} The typed result.
   * @throws {TypeError} Before any load or call, for a name that is not a non-empty string.
   */
  removeLabel(userId: number, integrationId: number, repo: GithubIssueRepo, number: number, name: string): Promise<RemoveLabelResult> {
    assertLabelNames([name]);

    if (!isAddressableLabel(name)) return Promise.resolve({ kind: 'unprocessable' });

    return this.runner.run<RemoveLabelResult>(userId, integrationId, 'remove_label', ISSUE_WRITE_PERMISSIONS, (token) =>
      this.labelClient.removeLabel(token, repo, number, name));
  }
}

/**
 * Validates the names of an `addLabels` call; the message is fixed and never echoes a value. Shared
 * with the typed fake.
 * @param {string[]} names - The names.
 * @returns {void}
 * @throws {TypeError} When it is not a non-empty list of non-empty strings.
 */
export function assertLabelNames(names: string[]): void {
  if (!Array.isArray(names) || names.length === 0 || names.some((name) => typeof name !== 'string' || name === '')) {
    throw new TypeError('labels must be a non-empty list of names');
  }
}

/**
 * Validates a diff; the messages are fixed and never echo a value. Shared with
 * the typed fake, so a spec cannot pass with a payload the writer would refuse.
 * @param {GithubIssueChanges} changes - The diff.
 * @returns {void}
 * @throws {TypeError} When `changes` holds another field, an invalid value or nothing.
 */
export function assertIssueChanges(changes: GithubIssueChanges): void {
  const fields = Object.keys(changes);

  if (fields.some((key) => !CHANGE_FIELDS.has(key))) {
    throw new TypeError('changes may only hold title, body and state');
  }

  assertValues(changes);

  if (fields.every((key) => changes[key as keyof GithubIssueChanges] === undefined)) {
    throw new TypeError('changes must not be empty');
  }
}

/**
 * Validates the values of a diff's fields; the messages are fixed and never echo a value.
 * @param {GithubIssueChanges} changes - The diff.
 * @returns {void}
 */
function assertValues(changes: GithubIssueChanges): void {
  if (changes.title !== undefined && typeof changes.title !== 'string') {
    throw new TypeError('title must be a string');
  }

  if (changes.body !== undefined && changes.body !== null && typeof changes.body !== 'string') {
    throw new TypeError('body must be a string or null');
  }

  if (changes.state !== undefined && changes.state !== 'open' && changes.state !== 'closed') {
    throw new TypeError('state must be open or closed');
  }
}

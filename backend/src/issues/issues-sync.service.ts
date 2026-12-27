import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { IssueCandidates } from './issue-candidates.js';
import { type DependencySyncResult, IssueDependencySync } from './issue-dependency-sync.js';
import { IssueLinkStore } from './issue-link-store.js';
import { IssueParentSync } from './issue-parent-sync.js';
import { IssueRateLimitPauses } from './issue-rate-limit-pauses.js';
import { IssueSyncCommit } from './issue-sync-commit.js';
import { type FailedAttempt, IssueSyncGithub, type Target } from './issue-sync-github.js';
import { IssueSyncPush, type Synced, type WriteFailure } from './issue-sync-push.js';
import { IssueSyncReader, type SyncSubject } from './issue-sync-reader.js';
import { IssueSyncStatus, type ReconcileOutcome, stopped } from './issue-sync-status.js';
import { stampOf } from './timestamps.js';
import { AccountHandleService } from '../auth/account-handle.service.js';
import { Clock } from '../core/clock.js';
import {
  IntegrationsGithubIssueWriter,
  IntegrationsGithubService,
  type GithubIssueRepo,
} from '../integrations/integrations-github.public.js';
import { RepositoriesService } from '../repositories/repositories.service.js';

export type { ReconcileOutcome, StopReason } from './issue-sync-status.js';

/** One candidate integration's attempt: it ends in a commit, or in a failure. */
type Attempt = Synced | FailedAttempt;

/** What the guards hand to the walk. */
interface Ready {
  repo: GithubIssueRepo;
  /** The candidates that are not paused, in order. */
  free: number[];
  /** The candidates paused by a rate limit. */
  paused: number[];
}

/**
 * The two-way sync of one link (`docs/agents/modules/issues/sync.md`): the guards, the candidate
 * walk with its credential fallback, the read of GitHub first, the merge and push (`IssueSyncPush`)
 * and the commit. It is the only injector of `IntegrationsGithubIssueWriter` (a static spec enforces
 * it). It never receives or returns a credential: GitHub is reached through integration ids.
 * Logs carry the link id, the integration id and a result kind only.
 */
@Injectable()
export class IssuesSyncService {
  /**
   * @param {IssueSyncReader} reader - Guard 1 and the marker, local and base snapshot.
   * @param {IssueSyncCommit} commit - The reconcile's commit transaction.
   * @param {IssueCandidates} candidates - The integrations that may serve the repository.
   * @param {IssueRateLimitPauses} pauses - The in-memory rate-limit pauses and waiting sets.
   * @param {AccountHandleService} accounts - Auth's approval check (guard 2).
   * @param {RepositoriesService} repositories - The repository's status and names.
   * @param {IssueSyncGithub} gh - The `GET`, rename, probe and failure classification.
   * @param {IntegrationsGithubIssueWriter} writer - The `PATCH` and the label, dependency and sub-issue writes.
   * @param {IntegrationsGithubService} github - `getBlockedBy` and `getParentIssue`, the pulls' `GET`s.
   * @param {IssueDependencySync} dependencies - The dependency push/pull's DB-only half.
   * @param {IssueLinkStore} links - The link status writes.
   * @param {DataSource} dataSource - Opens the status transactions.
   * @param {Clock} clock - The time source.
   * @param {IssueSyncStatus} status - The `sync_failed` and rate-limit endings.
   * @param {IssueSyncPush} push - The merge and the writes of one attempt.
   * @param {IssueParentSync} parents - The parent push/pull's DB-only half.
   */
  constructor(
    private readonly reader: IssueSyncReader,
    private readonly commit: IssueSyncCommit,
    private readonly candidates: IssueCandidates,
    private readonly pauses: IssueRateLimitPauses,
    private readonly accounts: AccountHandleService,
    private readonly repositories: RepositoriesService,
    private readonly gh: IssueSyncGithub,
    private readonly writer: IntegrationsGithubIssueWriter,
    private readonly github: IntegrationsGithubService,
    private readonly dependencies: IssueDependencySync,
    private readonly links: IssueLinkStore,
    private readonly dataSource: DataSource,
    private readonly clock: Clock,
    private readonly status: IssueSyncStatus,
    private readonly push: IssueSyncPush,
    private readonly parents: IssueParentSync,
  ) {}

  /**
   * Reconciles one link: reads GitHub, merges per field, pushes the diff and commits.
   * @param {number} linkId - The link's internal id.
   * @param {{ lastAttempt: boolean }} options - `lastAttempt`: the job's last try, so a transient
   *   failure sets `sync_failed` with `retries_exhausted` instead of being retried.
   * @returns {Promise<ReconcileOutcome>} What happened; every state change was already written.
   */
  async reconcile(linkId: number, options: { lastAttempt: boolean }): Promise<ReconcileOutcome> {
    const subject = await this.reader.load(linkId);

    if (subject === null) return stopped('no_link');

    const gate = await this.#guard(subject);

    if (!('repo' in gate)) return gate;

    this.pauses.release(linkId);

    const outcome = await this.#walk(subject, gate, options.lastAttempt);

    return outcome.kind === 'transient' && options.lastAttempt ? this.status.fail(linkId, 'retries_exhausted') : outcome;
  }

  /**
   * Guards 2 to 5: the owner is approved, the repository is not Unavailable, a candidate resolves
   * and not every candidate is paused. No GitHub call is made before all pass.
   * @param {SyncSubject} subject - The snapshot.
   * @returns {Promise<Ready | ReconcileOutcome>} What the walk needs, or the final outcome.
   */
  async #guard(subject: SyncSubject): Promise<Ready | ReconcileOutcome> {
    if (!await this.accounts.isApproved(subject.userId)) return stopped('not_approved');

    const repo = await this.#repository(subject);

    if (repo === null || subject.repositoryId === null) return stopped('repository_unavailable');

    const resolution = await this.candidates.resolve(subject.userId, subject.repositoryId);

    if (resolution.kind === 'none') return this.status.fail(subject.linkId, resolution.reason);

    const paused = resolution.ids.filter((id) => this.pauses.isPaused(id));
    const free = resolution.ids.filter((id) => !paused.includes(id));

    return free.length === 0 ? this.status.waitOn(subject.linkId, paused) : { repo, free, paused };
  }

  /**
   * @param {SyncSubject} subject - The snapshot.
   * @returns {Promise<GithubIssueRepo | null>} The repository's id and names, or `null` when it is
   *   dangling or Unavailable (Unknown is allowed).
   */
  async #repository(subject: SyncSubject): Promise<GithubIssueRepo | null> {
    if (subject.repositoryId === null) return null;

    const summary = (await this.repositories.projectSummaries(subject.userId, [subject.repositoryId])).get(subject.repositoryId);

    return summary === undefined || summary.status === 'unavailable'
      ? null
      : { githubId: summary.githubId, owner: summary.owner, name: summary.name };
  }

  /**
   * Tries the candidates in order, restarting from the `GET` with the next one only on a
   * credential failure.
   * @param {SyncSubject} subject - The snapshot.
   * @param {Ready} ready - The repository and the candidates.
   * @param {boolean} lastAttempt - The job's last try.
   * @returns {Promise<ReconcileOutcome>} The outcome.
   */
  async #walk(subject: SyncSubject, ready: Ready, lastAttempt: boolean): Promise<ReconcileOutcome> {
    let sawForbidden = false;

    for (const integrationId of ready.free) {
      const attempt = await this.#attempt({ subject, repo: ready.repo, integrationId });

      if (attempt.kind !== 'fallback') return this.#settle(subject, attempt, lastAttempt);

      sawForbidden ||= attempt.reason === 'forbidden';
    }

    // A paused candidate may still serve the link, so a failed walk is not a credential failure yet.
    if (ready.paused.length > 0) return this.status.waitOn(subject.linkId, ready.paused);

    return this.status.fail(subject.linkId, sawForbidden ? 'forbidden' : 'credential_invalid');
  }

  /**
   * Turns a final attempt into an outcome, writing the state it implies.
   * @param {SyncSubject} subject - The snapshot.
   * @param {Exclude<Attempt, { kind: 'fallback' }>} attempt - The attempt.
   * @param {boolean} lastAttempt - The job's last try.
   * @returns {Promise<ReconcileOutcome>} The outcome.
   */
  async #settle(subject: SyncSubject, attempt: Exclude<Attempt, { kind: 'fallback' }>, lastAttempt: boolean): Promise<ReconcileOutcome> {
    switch (attempt.kind) {
      case 'synced':
        return this.#conclude(subject, attempt, lastAttempt);
      case 'gone':
        await this.dataSource.transaction((manager) => this.links.markGone(manager, subject.linkId, attempt.reason, stampOf(this.clock)));
        return stopped('gone');
      case 'access_lost':
        return this.status.fail(subject.linkId, attempt.reason);
      case 'rate_limited':
        return this.status.pause(subject.linkId, attempt.integrationId, attempt.resetAt);
      default:
        return { kind: 'transient' };
    }
  }

  /**
   * The dependency and parent syncs of the issue, then the commit, then the ending a failed write
   * asks for. The marker is kept while a label, a dependency or a parent is still owed, so it survives a
   * restart (`specs/issue-dependencies/sync.md#push-local-edge-github`).
   * @param {SyncSubject} subject - The snapshot.
   * @param {Synced} synced - The attempt's result and what served it.
   * @param {boolean} lastAttempt - The job's last try, shared with the field sync's budget.
   * @returns {Promise<ReconcileOutcome>} The outcome.
   */
  async #conclude(subject: SyncSubject, synced: Synced, lastAttempt: boolean): Promise<ReconcileOutcome> {
    const { failure } = synced;
    // After a failure that says GitHub or the credential cannot be used now, no further call is made.
    const reachable = failure === null || failure.kind === 'refused' || failure.kind === 'transient';
    const relations = reachable ? await this.#syncRelations(subject, synced, lastAttempt) : { kind: 'done' as const };
    const partial = failure !== null;
    const result = await this.commit.apply(subject, { ...synced.plan, partial, keepMarker: partial || relations.kind !== 'done' });

    if (relations.kind === 'rate_limited') return this.status.pause(subject.linkId, synced.integrationId, relations.resetAt);
    if (failure !== null) return this.#fail(subject, failure, lastAttempt);

    return { kind: result === 'done' && relations.kind === 'retry' ? 'transient' : result };
  }

  /**
   * The ending of an attempt whose writes stopped after what it sent was committed.
   * @param {SyncSubject} subject - The snapshot.
   * @param {WriteFailure} failure - Why they stopped.
   * @param {boolean} lastAttempt - The job's last try.
   * @returns {Promise<ReconcileOutcome>} The outcome.
   */
  #fail(subject: SyncSubject, failure: WriteFailure, lastAttempt: boolean): Promise<ReconcileOutcome> {
    return failure.kind === 'refused' || failure.kind === 'fallback'
      ? this.status.fail(subject.linkId, failure.reason)
      : this.#settle(subject, failure, lastAttempt);
  }

  /**
   * Dependencies first, then the parent; a rate limit stops the later step. The parent calls are
   * bound to the sub-issue's integration, and their writes address the parent.
   * @param {SyncSubject} subject - The snapshot.
   * @param {Synced} synced - The repository and integration that served the field sync.
   * @param {boolean} lastAttempt - The job's last try.
   * @returns {Promise<DependencySyncResult>} What is still owed by either.
   */
  async #syncRelations(subject: SyncSubject, synced: Synced, lastAttempt: boolean): Promise<DependencySyncResult> {
    const dependencies = await this.#syncDependencies(subject, synced, lastAttempt);

    if (dependencies.kind === 'rate_limited') return dependencies;

    const as = [subject.userId, synced.integrationId] as const;
    const parent = await this.parents.run(subject, {
      get: () => this.github.getParentIssue(...as, synced.repo, subject.githubNumber),
      add: (to, childId) => this.writer.addSubIssue(...as, to.repo, to.number, childId),
      remove: (from, childId) => this.writer.removeSubIssue(...as, from.repo, from.number, childId),
    }, lastAttempt);

    return parent.kind === 'done' ? dependencies : parent;
  }

  /**
   * Binds the dependency calls to this issue: the writer never leaves this service.
   * @param {SyncSubject} subject - The snapshot.
   * @param {Synced} synced - The repository and integration that served the field sync.
   * @param {boolean} lastAttempt - The job's last try.
   * @returns {Promise<DependencySyncResult>} What is still owed.
   */
  #syncDependencies(subject: SyncSubject, synced: Synced, lastAttempt: boolean): Promise<DependencySyncResult> {
    const target = [subject.userId, synced.integrationId, synced.repo, subject.githubNumber] as const;

    return this.dependencies.run(subject, {
      list: () => this.github.getBlockedBy(...target),
      add: (blockingGithubIssueId) => this.writer.addBlockedBy(...target, blockingGithubIssueId),
      remove: (blockingGithubIssueId) => this.writer.removeBlockedBy(...target, blockingGithubIssueId),
    }, lastAttempt);
  }

  /**
   * One candidate: the conditional `GET` (a `304` means GitHub equals the base), then the merge and
   * the writes, bound here to the link's issue.
   * @param {Target} target - The snapshot, the repository and the integration.
   * @returns {Promise<Attempt>} The attempt's result.
   */
  async #attempt(target: Target): Promise<Attempt> {
    const { subject, integrationId } = target;
    const read = await this.gh.read(target);

    if (read.kind !== 'read') return read;

    const issue = [subject.userId, integrationId] as const;
    const number = subject.githubNumber;
    const logged = async <T extends { kind: string }>(operation: string, call: Promise<T>): Promise<T> => {
      const result = await call;

      this.gh.log(subject.linkId, integrationId, operation, result.kind);

      return result;
    };

    return this.push.run(target, read, {
      update: (repo, changes) => logged('updateIssue', this.writer.updateIssue(...issue, repo, number, changes)),
      addLabels: (repo, names) => logged('addLabels', this.writer.addLabels(...issue, repo, number, names)),
      removeLabel: (repo, name) => logged('removeLabel', this.writer.removeLabel(...issue, repo, number, name)),
    });
  }
}

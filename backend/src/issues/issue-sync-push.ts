import { Injectable } from '@nestjs/common';
import { emptyDelta, hasChanges, type LabelDelta, type LabelMerge, mergeLabels } from './issue-label-merge.js';
import type { CommitPlan } from './issue-sync-commit.js';
import { type FailedAttempt, type GithubRead, IssueSyncGithub, type Target } from './issue-sync-github.js';
import { mergeFields, type MergePlan } from './issue-sync-merge.js';
import { wholeSeconds } from './timestamps.js';
import { labelKey } from '../core/label-key.js';
import type {
  AddLabelsResult,
  GithubIssueChanges,
  GithubIssueRepo,
  IssueUpdateResult,
  RemoveLabelResult,
} from '../integrations/integrations-github.public.js';

/**
 * The writes of one attempt, already bound to the link's issue and integration by the caller (only
 * the issues sync service may inject the writer). The caller logs each call.
 */
export interface IssueWrites {
  update(repo: GithubIssueRepo, changes: GithubIssueChanges): Promise<IssueUpdateResult>;
  addLabels(repo: GithubIssueRepo, names: string[]): Promise<AddLabelsResult>;
  removeLabel(repo: GithubIssueRepo, name: string): Promise<RemoveLabelResult>;
}

/** Why a sync that reached GitHub still could not send everything. */
export type WriteFailure =
  | FailedAttempt
  /** A rejected label write (`422`), or a label GitHub silently dropped: final, no fallback. */
  | { kind: 'refused'; reason: 'validation_failed' | 'forbidden' };

/** An attempt ready to commit, with what served it and what is still owed. */
export interface Synced {
  kind: 'synced';
  plan: CommitPlan;
  repo: GithubIssueRepo;
  integrationId: number;
  /** `null` when everything was sent; else the plan holds only what GitHub took. */
  failure: WriteFailure | null;
}

/** What the label writes did: what GitHub now holds, and the call that stopped them. */
interface LabelWrites {
  applied: LabelDelta;
  stopped: Exclude<AddLabelsResult | RemoveLabelResult, { kind: 'ok' }> | { kind: 'dropped' } | null;
}

/**
 * The merge and write half of one candidate's attempt: the per-field and per-label merges against
 * the base, the `PATCH` of the diff, then the label removals and additions. It calls GitHub only
 * through the `IssueWrites` it is handed.
 */
@Injectable()
export class IssueSyncPush {
  /**
   * @param {IssueSyncGithub} gh - Rename hand-off and failure classification.
   */
  constructor(private readonly gh: IssueSyncGithub) {}

  /**
   * Merges what was read with what Kerghan holds, and pushes the differences.
   * @param {Target} target - The snapshot, the repository and the integration.
   * @param {GithubRead} read - What the `GET` answered.
   * @param {IssueWrites} writes - The bound writes.
   * @returns {Promise<Synced | FailedAttempt>} What to commit, or why nothing was taken by GitHub.
   */
  async run(target: Target, read: GithubRead, writes: IssueWrites): Promise<Synced | FailedAttempt> {
    const { subject, integrationId } = target;
    const fields = mergeFields({
      local: subject.local,
      base: subject.base,
      remote: read.remote,
      localEditedAt: subject.marker?.updatedAt ?? subject.localUpdatedAt,
      remoteUpdatedAt: read.remoteUpdatedAt,
    });
    const labels = mergeLabels({ local: subject.localLabels, base: subject.baseLabels, remote: read.remoteLabels, fresh: read.fresh });
    const synced: Synced = { kind: 'synced', repo: read.repo, integrationId, failure: null, plan: planOf(read, fields, labels) };
    const failed = await this.#pushFields({ ...target, repo: read.repo }, fields, synced, writes);

    if (failed !== null) return failed;

    return hasChanges(labels.push) ? this.#pushLabels(target, labels, synced, writes) : synced;
  }

  /**
   * The `PATCH` of the field diff, when there is one.
   * @param {Target} target - The attempt's target.
   * @param {MergePlan} fields - The field merge.
   * @param {Synced} synced - The result, updated with what was sent.
   * @param {IssueWrites} writes - The bound writes.
   * @returns {Promise<FailedAttempt | null>} The failure of the `PATCH`, or `null`.
   */
  async #pushFields(target: Target, fields: MergePlan, synced: Synced, writes: IssueWrites): Promise<FailedAttempt | null> {
    if (Object.keys(fields.push).length === 0) return null;

    const put = await writes.update(target.repo, { ...fields.push });

    if (put.kind !== 'ok') return this.gh.classify(put, target);

    synced.repo = await this.gh.follow(target, put.renamedTo);
    Object.assign(synced.plan.baseValues, fields.push);
    synced.plan.pushed = true;
    synced.plan.githubUpdatedAt = wholeSeconds(put.issue.updatedAt);

    return null;
  }

  /**
   * The label writes and what they mean for the attempt. When GitHub took nothing at all, a failed
   * call ends the attempt as a failed `PATCH` does; otherwise what was taken is committed.
   * @param {Target} target - The attempt's target.
   * @param {LabelMerge} labels - The label merge.
   * @param {Synced} synced - The result so far.
   * @param {IssueWrites} writes - The bound writes.
   * @returns {Promise<Synced | FailedAttempt>} The attempt's result.
   */
  async #pushLabels(target: Target, labels: LabelMerge, synced: Synced, writes: IssueWrites): Promise<Synced | FailedAttempt> {
    const fieldsSent = synced.plan.pushed;
    const { applied, stopped } = await this.#writeLabels({ ...target, repo: synced.repo }, labels.push, writes);
    const agreed = { add: [...labels.adopt.add, ...applied.add], remove: [...labels.adopt.remove, ...applied.remove] };

    // Every label write invalidates the stored `ETag`.
    synced.plan.pushed = true;
    synced.plan.labels = { agreed, pulled: labels.pull };

    if (stopped === null) return synced;

    if (stopped.kind === 'dropped') return { ...synced, failure: { kind: 'refused', reason: 'forbidden' } };
    if (stopped.kind === 'unprocessable') return { ...synced, failure: { kind: 'refused', reason: 'validation_failed' } };

    const failure = await this.gh.classify(stopped, { ...target, repo: synced.repo });

    return fieldsSent || hasChanges(applied) ? { ...synced, failure } : failure;
  }

  /**
   * Removals first (to stay under GitHub's per-issue maximum), one call per name, then one `POST`.
   * The first failure stops the writes. A `404` on a removal means the label is already off.
   * @param {Target} target - The attempt's target.
   * @param {LabelDelta} push - What to write.
   * @param {IssueWrites} writes - The bound writes.
   * @returns {Promise<LabelWrites>} What GitHub holds now, and what stopped the writes.
   */
  async #writeLabels(target: Target, push: LabelDelta, writes: IssueWrites): Promise<LabelWrites> {
    const applied = emptyDelta();

    for (const name of push.remove) {
      const removed = await writes.removeLabel(target.repo, name);

      if (removed.kind !== 'ok' && removed.kind !== 'not_found') return { applied, stopped: removed };

      applied.remove.push(name);
    }

    return push.add.length === 0 ? { applied, stopped: null } : this.#addLabels(target, push.add, applied, writes);
  }

  /**
   * The one `POST`: every added name must come back, compared by `labelKey`.
   * @param {Target} target - The attempt's target.
   * @param {string[]} names - The names to add.
   * @param {LabelDelta} applied - What the removals did, completed with the names GitHub took.
   * @param {IssueWrites} writes - The bound writes.
   * @returns {Promise<LabelWrites>} What GitHub holds now, and what stopped the writes.
   */
  async #addLabels(target: Target, names: string[], applied: LabelDelta, writes: IssueWrites): Promise<LabelWrites> {
    const added = await writes.addLabels(target.repo, names);

    if (added.kind !== 'ok') return { applied, stopped: added };

    const returned = new Map(added.labels.map((name) => [labelKey(name), name]));
    const taken = names.flatMap((name) => returned.get(labelKey(name)) ?? []);

    applied.add.push(...taken);

    return { applied, stopped: taken.length === names.length ? null : { kind: 'dropped' } };
  }
}

/**
 * The plan of an attempt before anything is sent: what both sides agree on and what is pulled.
 * @param {GithubRead} read - What the `GET` answered.
 * @param {MergePlan} fields - The field merge.
 * @param {LabelMerge} labels - The label merge.
 * @returns {CommitPlan} The plan.
 */
function planOf(read: GithubRead, fields: MergePlan, labels: LabelMerge): CommitPlan {
  return {
    baseValues: { ...fields.adopt },
    pulled: fields.pull,
    pushed: false,
    githubUpdatedAt: read.githubUpdatedAt,
    etag: read.etag,
    labels: { agreed: labels.adopt, pulled: labels.pull },
  };
}

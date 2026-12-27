import { labelsByKey } from '../core/label-key.js';

/** A change to a label set: names to put (a kept key takes the new spelling) and names to drop. */
export interface LabelDelta {
  add: string[];
  remove: string[];
}

/** What the per-label merge reads. */
export interface LabelMergeInput {
  /** Kerghan's names (L). */
  local: string[];
  /** The base snapshot (B). */
  base: string[];
  /** GitHub's names (G); the base itself after a `304`. */
  remote: string[];
  /** Whether GitHub's names were read in this job (not assumed from the base). */
  fresh: boolean;
}

/** What the merge decided. */
export interface LabelMerge {
  /** What to write to GitHub: additions in Kerghan's spelling, removals in GitHub's. */
  push: LabelDelta;
  /** What local and base take from GitHub (skipped when the issue was edited meanwhile). */
  pull: LabelDelta;
  /** What the base takes whatever happens: both sides already agree. */
  adopt: LabelDelta;
}

/** One name of the three sets, by key: its spelling in each, `undefined` when absent. */
interface Sides {
  local: string | undefined;
  base: string | undefined;
  remote: string | undefined;
}

/**
 * The delta with nothing in it.
 * @returns {LabelDelta} A new empty delta.
 */
export function emptyDelta(): LabelDelta {
  return { add: [], remove: [] };
}

/**
 * Whether a delta changes anything.
 * @param {LabelDelta} delta - The delta.
 * @returns {boolean} `true` when it has a name to put or drop.
 */
export function hasChanges(delta: LabelDelta): boolean {
  return delta.add.length > 0 || delta.remove.length > 0;
}

/**
 * A set after some deltas, compared by `labelKey`.
 * @param {string[]} names - The set.
 * @param {...LabelDelta} deltas - The changes, applied in order.
 * @returns {string[]} The new set.
 */
export function applyLabels(names: string[], ...deltas: LabelDelta[]): string[] {
  const set = labelsByKey(names);

  for (const delta of deltas) {
    for (const key of labelsByKey(delta.remove).keys()) set.delete(key);
    for (const [key, name] of labelsByKey(delta.add)) set.set(key, name);
  }

  return [...set.values()];
}

/**
 * Both sides agree on presence, or changed the same way: the base follows GitHub.
 * @param {Sides} sides - One name.
 * @param {LabelMerge} merge - The plan being built.
 * @returns {void}
 */
function adopt(sides: Sides, merge: LabelMerge): void {
  const { local, base, remote } = sides;

  if (local !== undefined && remote !== undefined && base !== remote) merge.adopt.add.push(remote);
  if (local === undefined && remote === undefined && base !== undefined) merge.adopt.remove.push(base);
}

/**
 * The table of `docs/agents/specs/next-workable-issue/labels.md#github-sync` for one name, where the
 * compared value is "present or not": a label therefore never conflicts.
 * @param {Sides} sides - The name in the three sets.
 * @param {LabelMerge} merge - The plan being built.
 * @returns {void}
 */
function decide(sides: Sides, merge: LabelMerge): void {
  const { local, base, remote } = sides;
  const inLocal = local !== undefined;
  const localMoved = inLocal !== (base !== undefined);
  const remoteMoved = (remote !== undefined) !== (base !== undefined);

  if (localMoved && !remoteMoved) {
    if (inLocal) merge.push.add.push(local);
    else merge.push.remove.push(remote as string);
  } else if (remoteMoved && !localMoved) {
    if (remote !== undefined) merge.pull.add.push(remote);
    else merge.pull.remove.push(local as string);
  } else {
    adopt(sides, merge);
  }
}

/**
 * Merges Kerghan's and GitHub's label sets per name against the base snapshot, comparing by
 * `labelKey`. A name present on both sides takes GitHub's spelling when it was read in this job.
 * Pure: it reads nothing and writes nothing.
 * @param {LabelMergeInput} input - The three sets.
 * @returns {LabelMerge} What to push, pull and adopt.
 */
export function mergeLabels(input: LabelMergeInput): LabelMerge {
  const local = labelsByKey(input.local);
  const base = labelsByKey(input.base);
  const remote = labelsByKey(input.remote);
  const merge: LabelMerge = { push: emptyDelta(), pull: emptyDelta(), adopt: emptyDelta() };

  for (const key of new Set([...local.keys(), ...base.keys(), ...remote.keys()])) {
    const sides = { local: local.get(key), base: base.get(key), remote: remote.get(key) };

    decide(sides, merge);

    const respelled = input.fresh && sides.local !== undefined && sides.remote !== undefined && sides.local !== sides.remote;

    if (respelled) merge.pull.add.push(sides.remote as string);
  }

  return merge;
}

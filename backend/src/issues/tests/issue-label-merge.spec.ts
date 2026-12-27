import { applyLabels, mergeLabels, type LabelMerge } from '../issue-label-merge.js';

const delta = (add: string[] = [], remove: string[] = []) => ({ add, remove });
const merge = (local: string[], base: string[], remote: string[], fresh = true): LabelMerge => mergeLabels({ local, base, remote, fresh });
const NOTHING = { push: delta(), pull: delta(), adopt: delta() };

describe('mergeLabels', () => {
  it.each([
    ['absent everywhere but equal: L = B = G present', ['a'], ['a'], ['a'], NOTHING],
    ['added on GitHub: pull', [], [], ['a'], { ...NOTHING, pull: delta(['a']) }],
    ['removed on GitHub: pull', ['a'], ['a'], [], { ...NOTHING, pull: delta([], ['a']) }],
    ['added locally: push', ['a'], [], [], { ...NOTHING, push: delta(['a']) }],
    ['removed locally: push', [], ['a'], ['a'], { ...NOTHING, push: delta([], ['a']) }],
    ['added on both sides: the base takes it', ['a'], [], ['a'], { ...NOTHING, adopt: delta(['a']) }],
    ['removed on both sides: the base drops it', [], ['a'], [], { ...NOTHING, adopt: delta([], ['a']) }],
  ])('%s', (_label, local, base, remote, expected) => {
    expect(merge(local, base, remote)).toEqual(expected);
  });

  it('compares by labelKey, and removes with GitHub\'s spelling', () => {
    expect(merge([], ['Bug'], ['BUG']).push).toEqual(delta([], ['BUG']));
    expect(merge(['bug'], [], ['Bug'])).toEqual({ ...NOTHING, pull: delta(['Bug']), adopt: delta(['Bug']) });
  });

  it('takes GitHub\'s spelling on a pull, and only when GitHub was read', () => {
    expect(merge(['bug'], ['bug'], ['Bug']).pull).toEqual(delta(['Bug']));
    expect(merge(['BUG'], ['bug'], ['bug'], false)).toEqual(NOTHING);
  });

  it('keeps accent variants apart', () => {
    expect(merge(['café'], ['cafe'], ['cafe'])).toEqual({ ...NOTHING, push: delta(['café'], ['cafe']) });
  });

  it('applies deltas by key', () => {
    expect(applyLabels(['a', 'b'], delta(['B', 'c'], ['A']), delta([], ['C']))).toEqual(['B']);
  });
});

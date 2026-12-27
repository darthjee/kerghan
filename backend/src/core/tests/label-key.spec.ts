import { isAddressableLabel, isStorableLabel, labelKey, labelsByKey, sameLabels } from '../label-key.js';

describe('labelKey', () => {
  it('compares case-insensitively', () => {
    expect(labelKey('Ready For QA')).toBe(labelKey('ready for qa'));
  });

  it('keeps accent variants apart', () => {
    expect(labelKey('café')).not.toBe(labelKey('cafe'));
  });

  it('treats the composed and decomposed forms of a name as one', () => {
    expect(labelKey('Caf\u00c9')).toBe(labelKey('cafe\u0301'));
  });

  it('collapses names sharing a key to the first one', () => {
    expect([...labelsByKey(['Bug', 'BUG', 'docs']).values()]).toEqual(['Bug', 'docs']);
  });

  it('compares sets by key, whatever the order and case', () => {
    expect(sameLabels(['a', 'B'], ['b', 'A'])).toBe(true);
    expect(sameLabels(['a'], ['a', 'b'])).toBe(false);
    expect(sameLabels(['a', 'c'], ['a', 'b'])).toBe(false);
    expect(sameLabels([], [])).toBe(true);
  });

  it('knows which names a URL path segment can carry', () => {
    expect(['a/b #?', '...'].map(isAddressableLabel)).toEqual([true, true]);
    expect(['', '.', '..', 'bad\ud800'].map(isAddressableLabel)).toEqual([false, false, false, false]);
  });

  it('refuses a name longer than the column, counting code points', () => {
    expect(isStorableLabel('🚀'.repeat(255))).toBe(true);
    expect(isStorableLabel('a'.repeat(256))).toBe(false);
    // NFC expands this composition-excluded character to three code points.
    expect(isStorableLabel('\u{1D160}'.repeat(200))).toBe(false);
  });
});

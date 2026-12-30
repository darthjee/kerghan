import {
  MAX_LABEL_LENGTH, MAX_LABELS, validateNewLabel,
} from '../../../../../assets/js/utils/validation/labelValidators.js';

describe('validateNewLabel', () => {
  const messageOf = (name, labels = []) => validateNewLabel(name, labels).labels;

  it('accepts a name of 50 code points, trimmed', () => {
    expect(validateNewLabel(` ${'\u{1F600}'.repeat(MAX_LABEL_LENGTH)} `, [])).toEqual({});
  });

  it('refuses 51 code points', () => {
    expect(messageOf('x'.repeat(MAX_LABEL_LENGTH + 1))).toBe('Label must be at most 50 characters');
  });

  it('refuses a blank name', () => {
    expect(messageOf('   ')).toBe('Label cannot be blank');
  });

  ['.', ' .. '].forEach((name) => {
    it(`refuses "${name}"`, () => {
      expect(messageOf(name)).toBe('Label cannot be "." or ".."');
    });
  });

  it('refuses a lone surrogate', () => {
    expect(messageOf('a\uD800')).toBe('Label contains an invalid character');
  });

  it('refuses a duplicate by labelKey, accepting an accent variant', () => {
    expect(messageOf('BUG', ['bug'])).toBe('The issue already has this label');
    expect(messageOf('b\u00fag', ['bug'])).toBeUndefined();
  });

  it('refuses the 101st label', () => {
    const labels = Array.from({ length: MAX_LABELS }, (_, index) => `l${index}`);

    expect(messageOf('more', labels)).toBe('An issue takes at most 100 labels');
    expect(messageOf('more', labels.slice(1))).toBeUndefined();
  });

  it('keys the message under the given field', () => {
    expect(validateNewLabel('', [], 'name')).toEqual({ name: 'Label cannot be blank' });
  });
});

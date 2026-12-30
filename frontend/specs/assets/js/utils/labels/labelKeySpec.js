import { labelKey, sameLabels } from '../../../../../assets/js/utils/labels/labelKey.js';

describe('labelKey', () => {
  it('lower-cases the name', () => {
    expect(labelKey('Bug')).toBe('bug');
  });

  it('normalises to NFC, keeping accents distinct', () => {
    expect(labelKey('Cafe\u0301')).toBe(labelKey('caf\u00e9'));
    expect(labelKey('caf\u00e9')).not.toBe(labelKey('cafe'));
  });

  describe('sameLabels', () => {
    it('ignores order and case', () => {
      expect(sameLabels(['Bug', 'ready'], ['READY', 'bug'])).toBe(true);
    });

    it('tells different sets apart', () => {
      expect(sameLabels(['bug'], ['bug', 'ready'])).toBe(false);
      expect(sameLabels(['bug'], ['ready'])).toBe(false);
    });

    it('treats omitted lists as empty', () => {
      expect(sameLabels()).toBe(true);
      expect(sameLabels(undefined, ['bug'])).toBe(false);
    });
  });
});

import isClaimed from '../../../../../../../assets/js/components/resources/issues/claim/isClaimed.js';

describe('isClaimed', () => {
  const now = Date.parse('2026-11-07T12:00:00.000Z');

  it('is true while the claim expires after now', () => {
    expect(isClaimed({ expiresAt: '2026-11-07T12:00:01.000Z' }, now)).toBeTrue();
  });

  it('is false for an expired claim', () => {
    expect(isClaimed({ expiresAt: '2026-11-07T12:00:00.000Z' }, now)).toBeFalse();
  });

  it('is false without a claim', () => {
    expect(isClaimed(null)).toBeFalse();
    expect(isClaimed(undefined)).toBeFalse();
  });
});

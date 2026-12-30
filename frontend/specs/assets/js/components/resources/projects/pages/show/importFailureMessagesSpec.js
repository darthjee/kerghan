import IMPORT_FAILURE_MESSAGES, { GENERIC_IMPORT_FAILURE } from '../../../../../../../../assets/js/components/resources/projects/pages/show/importFailureMessages.js';

describe('importFailureMessages', () => {
  it('words every failure reason, each differently', () => {
    const reasons = [
      'rate_limited', 'credential_unusable', 'github_unavailable', 'repository_unavailable',
      'repository_changed', 'interrupted',
    ];

    expect([...IMPORT_FAILURE_MESSAGES.keys()]).toEqual(reasons);
    expect(new Set(IMPORT_FAILURE_MESSAGES.values()).size).toBe(reasons.length);
  });

  it('has a generic sentence for an unknown reason', () => {
    expect(GENERIC_IMPORT_FAILURE).toBe('The import failed.');
  });
});

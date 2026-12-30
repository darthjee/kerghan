import { listingVerdict } from '../issue-import-failures.js';

describe('listingVerdict', () => {
  it.each([
    [{ kind: 'invalid_credentials' }, { kind: 'fallback' }],
    [{ kind: 'forbidden' }, { kind: 'fallback' }],
    [{ kind: 'integration_unusable', reason: 'status' }, { kind: 'fallback' }],
    [{ kind: 'rate_limited', resetAt: null }, { kind: 'rate_limited', resetAt: null }],
    [{ kind: 'not_found' }, { kind: 'failed', reason: 'repository_unavailable' }],
    [{ kind: 'gone' }, { kind: 'failed', reason: 'repository_unavailable' }],
    [{ kind: 'moved' }, { kind: 'failed', reason: 'repository_unavailable' }],
    [{ kind: 'unavailable', reason: 'server_error' }, { kind: 'failed', reason: 'github_unavailable' }],
  ] as const)('%o -> %o', (answer, verdict) => {
    expect(listingVerdict(answer)).toEqual(verdict);
  });
});

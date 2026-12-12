import { FakeClock } from '../../core/tests/support/fake-clock.js';
import { hasNextLink } from '../github-http.js';
import { classifyRepoResponse, type RepoOperation } from '../github-repo-response.js';
import { START } from './support/github-repo-client-harness.js';

describe('classifyRepoResponse', () => {
  const clock = new FakeClock(START);
  const none = { rateLimitRemaining: null, rateLimitReset: null, retryAfter: null };

  it('returns null for a 200, so the body is parsed next', () => {
    expect(classifyRepoResponse('user_repos', 200, none, true, clock)).toBeNull();
  });

  it.each<[RepoOperation, number, boolean, unknown]>([
    ['installation_repos', 404, true, { kind: 'unavailable', reason: 'unexpected' }],
    ['handle_repos', 403, false, { kind: 'unavailable', reason: 'forbidden' }],
    ['handle_repos', 401, false, { kind: 'unavailable', reason: 'unexpected' }],
  ])('maps %s %i (authenticated: %p)', (operation, status, authenticated, expected) => {
    expect(classifyRepoResponse(operation, status, none, authenticated, clock)).toEqual(expected);
  });
});

describe('hasNextLink', () => {
  it.each([
    [null, false],
    ['', false],
    ['<https://api.github.com/x?page=9>; rel="last"', false],
    ['<https://api.github.com/x?page=2>; rel="next", <https://api.github.com/x?page=9>; rel="last"', true],
    ['<https://evil.example.com/x>; rel="next"', true],
  ])('reads %p as %p', (link, expected) => {
    expect(hasNextLink(link)).toBe(expected);
  });
});

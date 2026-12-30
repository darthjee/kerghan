import { FakeClock } from '../../core/tests/support/fake-clock.js';
import { IssueNextRateLimiter } from '../issue-next-rate-limiter.js';
import type { IssuesConfig } from '../issues-config.js';

describe('IssueNextRateLimiter', () => {
  it('allows the configured calls per window', () => {
    const clock = new FakeClock(new Date('2026-06-01T12:00:00Z'));
    const limiter = new IssueNextRateLimiter(clock, { nextMaxPerWindow: 2, nextWindowMs: 1_000 } as IssuesConfig);

    expect([limiter.consume(1), limiter.consume(1)]).toEqual([{ allowed: true }, { allowed: true }]);
    expect(limiter.consume(1)).toEqual({ allowed: false, retryAfterMs: 1_000 });

    clock.advance(1_000);
    expect(limiter.consume(1)).toEqual({ allowed: true });
  });
});

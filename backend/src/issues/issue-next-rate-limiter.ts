import { Injectable } from '@nestjs/common';
import { FixedWindowRateLimiter } from './fixed-window-rate-limiter.js';
import { IssuesConfig } from './issues-config.js';
import { Clock } from '../core/clock.js';

/**
 * The per-user rate limit of `next.json`
 * (`docs/agents/specs/next-workable-issue/next-issue.md#access-credentials-rate-limits-and-logging`):
 * a `FixedWindowRateLimiter` of `nextMaxPerWindow` calls per `nextWindowMs`, its own window.
 */
@Injectable()
export class IssueNextRateLimiter extends FixedWindowRateLimiter {
  /**
   * @param {Clock} clock - The time source.
   * @param {IssuesConfig} config - Supplies `nextMaxPerWindow` and `nextWindowMs`.
   */
  constructor(clock: Clock, config: IssuesConfig) {
    super(clock, config.nextMaxPerWindow, config.nextWindowMs);
  }
}

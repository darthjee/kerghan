import { inspect } from 'node:util';
import { CANARY_FRAGMENT, IntegrationsHarness } from './integrations-harness.js';

/** What the leak check reads: the logger double, the stored rows and the flow's state rows. */
export type LeakCheckedHarness = Pick<IntegrationsHarness, 'logger' | 'repo'> & { states: { rows: readonly unknown[] } };

/**
 * Asserts no canary reached a logger call, a stored row's `metadata` or
 * `secretHint`, or a state row. Every flow hook must run it after each test.
 * @param {LeakCheckedHarness} h - The harness.
 * @returns {void}
 */
export function expectNoCanaryLeak(h: LeakCheckedHarness): void {
  const logged = Object.values(h.logger).flatMap((mock) => mock.mock.calls);

  expect(inspect(logged, { depth: 10 })).not.toContain(CANARY_FRAGMENT);
  expect(JSON.stringify(h.repo.rows.map((row) => [row.metadata, row.secretHint]))).not.toContain(CANARY_FRAGMENT);
  expect(JSON.stringify(h.states.rows)).not.toContain(CANARY_FRAGMENT);
}

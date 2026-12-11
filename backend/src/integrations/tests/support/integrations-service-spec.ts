import { inspect } from 'node:util';
import { HttpException } from '@nestjs/common';
import {
  buildIntegrationsHarness,
  CANARY_CLASSIC,
  CANARY_FRAGMENT,
  HarnessOptions,
  IntegrationsHarness,
} from './integrations-harness.js';

/** The owner id used by the IntegrationsService specs. */
export const USER = 7;

/** Getter for the current harness, able to swap it for one built with custom options. */
export interface IntegrationsServiceHarness {
  (): IntegrationsHarness;
  /** Replaces the current harness with a fresh one built with the given options. */
  rebuild(options: HarnessOptions): IntegrationsHarness;
}

/**
 * Builds a PAT creation envelope with the canary classic token.
 *
 * @param {Record<string, unknown>} overrides - Fields overriding the defaults.
 * @returns {never} The envelope, typed loosely so specs can pass invalid shapes.
 */
export function envelope(overrides: Record<string, unknown> = {}): never {
  return { label: 'Work', provider: 'github', type: 'pat', credential: { token: CANARY_CLASSIC }, ...overrides } as never;
}

/**
 * Awaits a promise expected to reject with an HttpException.
 *
 * @param {Promise<unknown>} promise - The call expected to fail.
 * @returns {Promise<{ status: number; body: Record<string, unknown> }>} The status and body of the exception.
 */
export async function httpError(promise: Promise<unknown>): Promise<{ status: number; body: Record<string, unknown> }> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(HttpException);
    const exception = error as HttpException;
    return { status: exception.getStatus(), body: exception.getResponse() as Record<string, unknown> };
  }

  throw new Error('expected an HttpException');
}

/**
 * Asserts that a value does not leak the canary credential fragment.
 *
 * @param {unknown} value - The value to inspect.
 * @returns {void}
 */
export function expectNoCanary(value: unknown): void {
  expect(inspect(value, { depth: 10 })).not.toContain(CANARY_FRAGMENT);
  expect(JSON.stringify(value) ?? '').not.toContain(CANARY_FRAGMENT);
}

/**
 * Registers `beforeEach` (fresh harness) and the strict canary `afterEach` for a spec.
 * The canary check covers the logger calls and the stored rows of the current harness,
 * including one swapped in through `rebuild`.
 *
 * @returns {IntegrationsServiceHarness} A getter for the current harness.
 */
export function useIntegrationsServiceHarness(): IntegrationsServiceHarness {
  let harness: IntegrationsHarness;
  const current = ((): IntegrationsHarness => harness) as IntegrationsServiceHarness;

  current.rebuild = (options: HarnessOptions): IntegrationsHarness => {
    harness = buildIntegrationsHarness(options);
    return harness;
  };

  beforeEach(() => {
    harness = buildIntegrationsHarness();
  });

  afterEach(() => {
    expectNoCanary(harness.logger.warn.mock.calls);
    expectNoCanary(harness.logger.error.mock.calls);
    expectNoCanary(harness.logger.info.mock.calls);
    expectNoCanary(harness.repo.rows.map(({ metadata, secretHint, githubLogin, label }) => ({
      metadata,
      secretHint,
      githubLogin,
      label,
    })));
  });

  return current;
}

import { Inject, Injectable } from '@nestjs/common';
import type { IntegrationProvider } from '../integration-enums.js';
import { PROVIDER_STRATEGIES, type ProviderStrategy } from './provider-strategy.js';

/**
 * Looks up provider strategies by `provider`. The only place the generic
 * Repositories code resolves provider-specific behaviour; mirrors
 * `IntegrationTypeRegistry`, keyed by `provider` instead of `type` (see
 * issue #737's "Provider ↔ Integration relationship").
 */
@Injectable()
export class ProviderRegistry {
  private readonly strategies: Map<IntegrationProvider, ProviderStrategy>;

  /**
   * @param {ProviderStrategy[]} strategies - Every registered strategy, in registry order.
   */
  constructor(@Inject(PROVIDER_STRATEGIES) strategies: ProviderStrategy[]) {
    this.strategies = new Map(strategies.map((strategy) => [strategy.provider, strategy]));
  }

  /**
   * Finds the strategy for a provider.
   * @param {IntegrationProvider} provider - The provider.
   * @returns {ProviderStrategy | undefined} The strategy, or `undefined` when unregistered.
   */
  find(provider: IntegrationProvider): ProviderStrategy | undefined {
    return this.strategies.get(provider);
  }

  /**
   * Resolves the strategy for a provider, throwing on an unknown one.
   * @param {IntegrationProvider} provider - The provider.
   * @returns {ProviderStrategy} The strategy.
   */
  get(provider: IntegrationProvider): ProviderStrategy {
    const strategy = this.find(provider);

    if (strategy === undefined) {
      throw new Error(`unknown provider: ${provider}`);
    }

    return strategy;
  }
}

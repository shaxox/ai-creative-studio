/**
 * ProviderRegistry — Central registry for all provider instances.
 *
 * Responsibilities:
 * - Register / unregister providers
 * - Capability queries ("which providers can generate images?")
 * - Model discovery
 * - Health status aggregation
 *
 * Contains NO provider-specific execution logic.
 */

import type {
  Provider,
  ProviderId,
  ProviderCapability,
  ProviderHealth,
  ModelDescriptor,
} from './types';

export class ProviderRegistry {
  private providers = new Map<ProviderId, Provider>();

  /** Register a provider. Replaces if same ID exists. */
  register(provider: Provider): void {
    this.providers.set(provider.metadata.id, provider);
  }

  /** Unregister a provider by ID. */
  unregister(providerId: ProviderId): boolean {
    return this.providers.delete(providerId);
  }

  /** Get a provider by ID. */
  get(providerId: ProviderId): Provider | undefined {
    return this.providers.get(providerId);
  }

  /** Check if a provider is registered. */
  has(providerId: ProviderId): boolean {
    return this.providers.has(providerId);
  }

  /** List all registered providers. */
  listAll(): Provider[] {
    return Array.from(this.providers.values());
  }

  /** List provider IDs. */
  listIds(): ProviderId[] {
    return Array.from(this.providers.keys());
  }

  /** Find all providers that support a given capability. */
  findByCapability(capability: ProviderCapability): Provider[] {
    return this.listAll().filter((p) => p.supportsCapability(capability));
  }

  /** Check if any registered provider supports a capability. */
  hasCapability(capability: ProviderCapability): boolean {
    return this.findByCapability(capability).length > 0;
  }

  /** Aggregate health status for all providers. */
  async checkAllHealth(): Promise<Map<ProviderId, ProviderHealth>> {
    const results = new Map<ProviderId, ProviderHealth>();
    for (const [id, provider] of this.providers) {
      try {
        const health = await provider.healthCheck();
        results.set(id, health);
      } catch {
        results.set(id, {
          status: 'UNAVAILABLE',
          message: 'Health check failed',
          checkedAt: new Date().toISOString(),
        });
      }
    }
    return results;
  }

  /** Get health for a single provider. */
  async checkHealth(providerId: ProviderId): Promise<ProviderHealth | null> {
    const provider = this.providers.get(providerId);
    if (!provider) return null;
    return provider.healthCheck();
  }

  /** Discover all models across all providers. */
  async discoverModels(): Promise<ModelDescriptor[]> {
    const allModels: ModelDescriptor[] = [];
    for (const provider of this.providers.values()) {
      try {
        const models = await provider.listModels();
        allModels.push(...models);
      } catch {
        // Skip providers that fail model discovery
      }
    }
    return allModels;
  }

  /** Find models for a specific capability. */
  async findModels(capability: ProviderCapability): Promise<ModelDescriptor[]> {
    const allModels = await this.discoverModels();
    return allModels.filter((m) => m.capabilities.includes(capability));
  }

  /** Get the count of registered providers. */
  get size(): number {
    return this.providers.size;
  }

  /** Clear all registered providers. */
  clear(): void {
    this.providers.clear();
  }
}

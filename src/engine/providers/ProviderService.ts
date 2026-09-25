/**
 * ProviderService — Coordinating facade for the provider layer.
 *
 * Wraps ProviderRegistry + ProviderRouter into a single service
 * that the ExecutionEngine and IPC layer can depend on.
 *
 * This service:
 * - Manages provider lifecycle (register, remove, health)
 * - Routes execution requests to the right provider
 * - Provides capability/model queries
 * - Stores provider configurations
 * - Never exposes raw credentials
 *
 * The ExecutionEngine should depend on ProviderService, not on
 * individual providers, to remain truly provider-agnostic.
 */

import type {
  Provider,
  ProviderId,
  ProviderCapability,
  ProviderHealth,
  ProviderConfig,
  ModelDescriptor,
  ProviderRequest,
  ProviderResult,
  OnProgress,
} from './types';
import { ProviderError } from './types';
import { ProviderRegistry } from './ProviderRegistry';
import { ProviderRouter, type RouteRequest } from './ProviderRouter';

/** Summary of a provider for external consumers (e.g., renderer). */
export interface ProviderSummary {
  id: ProviderId;
  name: string;
  type: string;
  version: string;
  description?: string;
  capabilities: ProviderCapability[];
  health: ProviderHealth | null;
}

/** Capability support matrix for a single provider. */
export interface CapabilityMatrix {
  providerId: ProviderId;
  providerName: string;
  capabilities: Record<ProviderCapability, boolean>;
}

export class ProviderService {
  readonly registry: ProviderRegistry;
  readonly router: ProviderRouter;
  private configs = new Map<ProviderId, ProviderConfig>();
  private healthCache = new Map<ProviderId, ProviderHealth>();

  constructor() {
    this.registry = new ProviderRegistry();
    this.router = new ProviderRouter(this.registry);
  }

  // ---- Provider Lifecycle ----

  /** Register a provider and optionally set its configuration. */
  registerProvider(provider: Provider, config?: ProviderConfig): void {
    this.registry.register(provider);
    if (config) {
      this.configs.set(provider.metadata.id, config);
    }
  }

  /** Unregister a provider. */
  unregisterProvider(providerId: ProviderId): boolean {
    this.configs.delete(providerId);
    this.healthCache.delete(providerId);
    return this.registry.unregister(providerId);
  }

  /** Get a registered provider. */
  getProvider(providerId: ProviderId): Provider | undefined {
    return this.registry.get(providerId);
  }

  // ---- Configuration ----

  /** Store a provider configuration (never contains raw credentials). */
  setConfig(config: ProviderConfig): void {
    this.configs.set(config.providerId, config);
  }

  /** Get configuration for a provider. */
  getConfig(providerId: ProviderId): ProviderConfig | undefined {
    return this.configs.get(providerId);
  }

  /** Validate a provider's configuration. */
  async validateConfig(providerId: ProviderId): Promise<{ valid: boolean; errors: string[] }> {
    const provider = this.registry.get(providerId);
    if (!provider) {
      return { valid: false, errors: [`Provider '${providerId}' not found`] };
    }

    const config = this.configs.get(providerId);
    if (!config) {
      return { valid: false, errors: [`No configuration for provider '${providerId}'`] };
    }

    return provider.validateConfig(config);
  }

  // ---- Health ----

  /** Check health for a specific provider. */
  async checkHealth(providerId: ProviderId): Promise<ProviderHealth | null> {
    const health = await this.registry.checkHealth(providerId);
    if (health) {
      this.healthCache.set(providerId, health);
    }
    return health;
  }

  /** Check health for all registered providers. */
  async checkAllHealth(): Promise<Map<ProviderId, ProviderHealth>> {
    const results = await this.registry.checkAllHealth();
    for (const [id, health] of results) {
      this.healthCache.set(id, health);
    }
    return results;
  }

  /** Get the last known health for a provider (cached). */
  getCachedHealth(providerId: ProviderId): ProviderHealth | null {
    return this.healthCache.get(providerId) ?? null;
  }

  // ---- Capability Queries ----

  /** Find all providers that support a given capability. */
  findByCapability(capability: ProviderCapability): Provider[] {
    return this.registry.findByCapability(capability);
  }

  /** Check if any registered provider supports a capability. */
  hasCapability(capability: ProviderCapability): boolean {
    return this.registry.hasCapability(capability);
  }

  /** Build a capability matrix showing which providers support which capabilities. */
  buildCapabilityMatrix(capabilities: ProviderCapability[]): CapabilityMatrix[] {
    return this.registry.listAll().map((provider) => ({
      providerId: provider.metadata.id,
      providerName: provider.metadata.name,
      capabilities: Object.fromEntries(
        capabilities.map((cap) => [cap, provider.supportsCapability(cap)]),
      ) as Record<ProviderCapability, boolean>,
    }));
  }

  // ---- Model Discovery ----

  /** Discover all models across all providers. */
  async discoverModels(): Promise<ModelDescriptor[]> {
    return this.registry.discoverModels();
  }

  /** Find models for a specific capability. */
  async findModels(capability: ProviderCapability): Promise<ModelDescriptor[]> {
    return this.registry.findModels(capability);
  }

  // ---- Routing & Execution ----

  /** Route a request and return the selected provider + model. */
  async route(request: RouteRequest): Promise<{ provider: Provider; modelId?: string }> {
    return this.router.route(request);
  }

  /**
   * Execute a provider request through the routing layer.
   *
   * If the request has a specific providerId in its context,
   * that provider is used directly. Otherwise, the router
   * selects a provider based on capability.
   */
  async execute(
    request: ProviderRequest,
    onProgress: OnProgress,
  ): Promise<ProviderResult> {
    // If a specific provider is requested (not the 'service' sentinel), use it directly
    const targetProviderId = request.context.providerId;
    let provider: Provider | undefined;

    if (targetProviderId && targetProviderId !== 'service') {
      provider = this.registry.get(targetProviderId);
      if (!provider) {
        throw new ProviderError(
          'PROVIDER_UNAVAILABLE',
          `Provider '${targetProviderId}' not found`,
          targetProviderId,
        );
      }
    } else {
      // Route based on capability
      const route = await this.router.route({
        capability: request.capability,
        preferredModelId: request.context.modelId,
      });
      provider = route.provider;
    }

    return provider.execute(request, onProgress);
  }

  // ---- Summaries (for IPC / UI) ----

  /** Get a list of provider summaries suitable for the renderer. */
  async listProviderSummaries(): Promise<ProviderSummary[]> {
    const providers = this.registry.listAll();
    const summaries: ProviderSummary[] = [];

    for (const provider of providers) {
      summaries.push({
        id: provider.metadata.id,
        name: provider.metadata.name,
        type: provider.metadata.type,
        version: provider.metadata.version,
        description: provider.metadata.description,
        capabilities: [...provider.metadata.capabilities.supported],
        health: this.healthCache.get(provider.metadata.id) ?? null,
      });
    }

    return summaries;
  }

  /** Get count of registered providers. */
  get providerCount(): number {
    return this.registry.size;
  }

  /** Clear all providers and configs. */
  clear(): void {
    this.registry.clear();
    this.configs.clear();
    this.healthCache.clear();
  }
}

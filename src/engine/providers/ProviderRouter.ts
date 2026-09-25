/**
 * ProviderRouter — Routes execution requests to eligible providers.
 *
 * Given a requested capability and execution context,
 * determines which provider should handle the request.
 *
 * Phase 4 supports:
 * - Capability matching
 * - Provider availability
 * - Explicit user/provider selection
 *
 * Does NOT implement autonomous provider selection or cost optimization.
 */

import type {
  Provider,
  ProviderId,
  ProviderCapability,
} from './types';
import { ProviderError } from './types';
import type { ProviderRegistry } from './ProviderRegistry';

export interface RouteRequest {
  capability: ProviderCapability;
  preferredProviderId?: ProviderId;
  preferredModelId?: string;
}

export interface RouteResult {
  provider: Provider;
  modelId?: string;
}

export class ProviderRouter {
  constructor(private registry: ProviderRegistry) {}

  /**
   * Route a request to the best available provider.
   *
   * Resolution order:
   * 1. If preferredProviderId is set and supports the capability → use it
   * 2. Otherwise, find any provider that supports the capability
   * 3. If none found → throw UNSUPPORTED_CAPABILITY
   */
  async route(request: RouteRequest): Promise<RouteResult> {
    // 1. Try preferred provider
    if (request.preferredProviderId) {
      const preferred = this.registry.get(request.preferredProviderId);
      if (preferred && preferred.supportsCapability(request.capability)) {
        // Verify health
        const health = await preferred.healthCheck();
        if (health.status === 'AVAILABLE') {
          return {
            provider: preferred,
            modelId: request.preferredModelId,
          };
        }
      }
    }

    // 2. Find eligible providers
    const eligible = this.registry.findByCapability(request.capability);
    if (eligible.length === 0) {
      throw new ProviderError(
        'UNSUPPORTED_CAPABILITY',
        `No provider supports capability: ${request.capability}`,
        request.preferredProviderId ?? 'none',
      );
    }

    // 3. Check health and return first available
    for (const provider of eligible) {
      try {
        const health = await provider.healthCheck();
        if (health.status === 'AVAILABLE') {
          return { provider };
        }
      } catch {
        // Skip unhealthy providers
      }
    }

    // 4. All providers unhealthy — return first one anyway with warning
    // (let the provider itself produce a proper error on execution)
    return { provider: eligible[0] };
  }

  /**
   * List all providers eligible for a capability.
   * Does not check health — just capability matching.
   */
  findEligible(capability: ProviderCapability): Provider[] {
    return this.registry.findByCapability(capability);
  }
}

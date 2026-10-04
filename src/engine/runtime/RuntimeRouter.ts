/**
 * RuntimeRouter — Routes execution requests to eligible runtimes.
 *
 * Given a requested capability and context, determines which
 * local runtime should handle the request.
 */

import type {
  Runtime,
  RuntimeId,
  RuntimeCapability,
} from './types';
import { RuntimeError } from './types';
import type { RuntimeRegistry } from './RuntimeRegistry';

export interface RuntimeRouteRequest {
  capability: RuntimeCapability;
  preferredRuntimeId?: RuntimeId;
  preferredModelId?: string;
}

export interface RuntimeRouteResult {
  runtime: Runtime;
  modelId?: string;
}

export class RuntimeRouter {
  constructor(private registry: RuntimeRegistry) {}

  async route(request: RuntimeRouteRequest): Promise<RuntimeRouteResult> {
    // 1. Try preferred runtime
    if (request.preferredRuntimeId) {
      const preferred = this.registry.get(request.preferredRuntimeId);
      if (preferred && preferred.supportsCapability(request.capability)) {
        const health = await preferred.healthCheck();
        if (health.status === 'HEALTHY' || health.status === 'DEGRADED') {
          return { runtime: preferred, modelId: request.preferredModelId };
        }
      }
    }

    // 2. Find eligible runtimes
    const eligible = this.registry.findByCapability(request.capability);
    if (eligible.length === 0) {
      throw new RuntimeError(
        'UNSUPPORTED_CAPABILITY',
        `No runtime supports capability: ${request.capability}`,
        request.preferredRuntimeId ?? 'none',
      );
    }

    // 3. Check health — return first healthy
    for (const runtime of eligible) {
      try {
        const health = await runtime.healthCheck();
        if (health.status === 'HEALTHY' || health.status === 'DEGRADED') {
          return { runtime };
        }
      } catch { /* skip */ }
    }

    // 4. All unhealthy — return first anyway
    return { runtime: eligible[0] };
  }

  findEligible(capability: RuntimeCapability): Runtime[] {
    return this.registry.findByCapability(capability);
  }
}

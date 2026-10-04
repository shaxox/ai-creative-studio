/**
 * RuntimeService — Coordinating facade for the runtime layer.
 *
 * Wraps RuntimeRegistry + RuntimeRouter + ModelRegistry + ResourceManager
 * + WorkerManager into a single service for the main process and IPC.
 *
 * PROVIDER vs RUNTIME:
 * - Provider: WHERE an AI service comes from (Gemini, cloud APIs)
 * - Runtime: HOW local inference is executed (workers, GPU, models)
 */

import type {
  RuntimeId,
  RuntimeCapability,
  RuntimeHealth,
  RuntimeRequest,
  RuntimeResult,
  RuntimeStatus,
  OnRuntimeProgress,
  ResourceStatus,
} from './types';
import { RuntimeError } from './types';
import { RuntimeRegistry } from './RuntimeRegistry';
import { RuntimeRouter, type RuntimeRouteRequest } from './RuntimeRouter';
import { ModelRegistry } from './ModelRegistry';
import { ResourceManager } from './ResourceManager';
import type { Runtime } from './types';

/** Summary for IPC / UI consumption. */
export interface RuntimeSummary {
  id: RuntimeId;
  name: string;
  type: string;
  version: string;
  description?: string;
  capabilities: RuntimeCapability[];
  status: RuntimeStatus;
  health: RuntimeHealth | null;
}

export interface ModelSummary {
  modelId: string;
  displayName: string;
  runtimeId: RuntimeId;
  capabilities: RuntimeCapability[];
  status: string;
  lifecycleState: string;
}

export interface WorkerSummary {
  id: string;
  runtimeId: string;
  state: string;
}

export class RuntimeService {
  readonly registry: RuntimeRegistry;
  readonly router: RuntimeRouter;
  readonly models: ModelRegistry;
  readonly resources: ResourceManager;
  private healthCache = new Map<RuntimeId, RuntimeHealth>();

  constructor() {
    this.registry = new RuntimeRegistry();
    this.router = new RuntimeRouter(this.registry);
    this.models = new ModelRegistry();
    this.resources = new ResourceManager();
  }

  // ---- Runtime Lifecycle ----

  async registerRuntime(runtime: Runtime): Promise<void> {
    this.registry.register(runtime);
    // Auto-register models
    try {
      const models = await runtime.listModels();
      for (const model of models) {
        this.models.register(model);
      }
    } catch { /* model discovery failure is non-fatal */ }
  }

  async unregisterRuntime(runtimeId: RuntimeId): Promise<void> {
    const runtime = this.registry.get(runtimeId);
    if (runtime) {
      await runtime.shutdown();
      // Remove associated models
      const runtimeModels = this.models.findByRuntime(runtimeId);
      for (const model of runtimeModels) {
        this.models.unregister(model.modelId);
      }
    }
    this.registry.unregister(runtimeId);
    this.healthCache.delete(runtimeId);
  }

  async initializeRuntime(runtimeId: RuntimeId): Promise<void> {
    const runtime = this.registry.get(runtimeId);
    if (!runtime) {
      throw new RuntimeError('RUNTIME_UNAVAILABLE', `Runtime '${runtimeId}' not found`, runtimeId);
    }
    await runtime.initialize();
  }

  // ---- Health ----

  async checkHealth(runtimeId: RuntimeId): Promise<RuntimeHealth | null> {
    const health = await this.registry.checkHealth(runtimeId);
    if (health) this.healthCache.set(runtimeId, health);
    return health;
  }

  async checkAllHealth(): Promise<Map<RuntimeId, RuntimeHealth>> {
    const results = await this.registry.checkAllHealth();
    for (const [id, health] of results) {
      this.healthCache.set(id, health);
    }
    return results;
  }

  getCachedHealth(runtimeId: RuntimeId): RuntimeHealth | null {
    return this.healthCache.get(runtimeId) ?? null;
  }

  // ---- Capability / Model Queries ----

  findByCapability(capability: RuntimeCapability): Runtime[] {
    return this.registry.findByCapability(capability);
  }

  hasCapability(capability: RuntimeCapability): boolean {
    return this.registry.hasCapability(capability);
  }

  // ---- Routing & Execution ----

  async route(request: RuntimeRouteRequest): Promise<{ runtime: Runtime; modelId?: string }> {
    return this.router.route(request);
  }

  async execute(
    request: RuntimeRequest,
    onProgress: OnRuntimeProgress,
  ): Promise<RuntimeResult> {
    const targetRuntimeId = request.context.runtimeId;
    let runtime: Runtime | undefined;

    if (targetRuntimeId) {
      runtime = this.registry.get(targetRuntimeId);
      if (!runtime) {
        throw new RuntimeError('RUNTIME_UNAVAILABLE', `Runtime '${targetRuntimeId}' not found`, targetRuntimeId);
      }
    } else {
      const route = await this.router.route({ capability: request.capability });
      runtime = route.runtime;
    }

    this.resources.jobStarted();
    try {
      return await runtime.execute(request, onProgress);
    } finally {
      this.resources.jobCompleted();
    }
  }

  // ---- Summaries (for IPC / UI) ----

  listRuntimeSummaries(): RuntimeSummary[] {
    return this.registry.listAll().map((runtime) => ({
      id: runtime.metadata.id,
      name: runtime.metadata.name,
      type: runtime.metadata.type,
      version: runtime.metadata.version,
      description: runtime.metadata.description,
      capabilities: [...runtime.metadata.capabilities],
      status: runtime.getStatus(),
      health: this.healthCache.get(runtime.metadata.id) ?? null,
    }));
  }

  listModelSummaries(): ModelSummary[] {
    return this.models.listAll().map((m) => ({
      modelId: m.modelId,
      displayName: m.displayName,
      runtimeId: m.runtimeId,
      capabilities: [...m.capabilities],
      status: m.status,
      lifecycleState: m.lifecycleState,
    }));
  }

  getResourceStatus(): ResourceStatus {
    return this.resources.getStatus();
  }

  // ---- Shutdown ----

  async shutdownAll(): Promise<void> {
    for (const runtime of this.registry.listAll()) {
      try {
        await runtime.shutdown();
      } catch { /* best effort */ }
    }
    this.registry.clear();
    this.models.clear();
    this.healthCache.clear();
    this.resources.reset();
  }

  get runtimeCount(): number {
    return this.registry.size;
  }
}

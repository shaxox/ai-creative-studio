/**
 * RuntimeRegistry — Central registry for local AI runtime instances.
 *
 * Manages runtime lifecycle, capability queries, and health.
 * Contains NO inference logic or process management.
 */

import type {
  Runtime,
  RuntimeId,
  RuntimeCapability,
  RuntimeHealth,
  RuntimeModel,
} from './types';

export class RuntimeRegistry {
  private runtimes = new Map<RuntimeId, Runtime>();

  register(runtime: Runtime): void {
    this.runtimes.set(runtime.metadata.id, runtime);
  }

  unregister(runtimeId: RuntimeId): boolean {
    return this.runtimes.delete(runtimeId);
  }

  get(runtimeId: RuntimeId): Runtime | undefined {
    return this.runtimes.get(runtimeId);
  }

  has(runtimeId: RuntimeId): boolean {
    return this.runtimes.has(runtimeId);
  }

  listAll(): Runtime[] {
    return Array.from(this.runtimes.values());
  }

  listIds(): RuntimeId[] {
    return Array.from(this.runtimes.keys());
  }

  findByCapability(capability: RuntimeCapability): Runtime[] {
    return this.listAll().filter((r) => r.supportsCapability(capability));
  }

  hasCapability(capability: RuntimeCapability): boolean {
    return this.findByCapability(capability).length > 0;
  }

  async checkAllHealth(): Promise<Map<RuntimeId, RuntimeHealth>> {
    const results = new Map<RuntimeId, RuntimeHealth>();
    for (const [id, runtime] of this.runtimes) {
      try {
        results.set(id, await runtime.healthCheck());
      } catch {
        results.set(id, {
          status: 'UNAVAILABLE',
          runtimeStatus: runtime.getStatus(),
          message: 'Health check failed',
          checkedAt: new Date().toISOString(),
        });
      }
    }
    return results;
  }

  async checkHealth(runtimeId: RuntimeId): Promise<RuntimeHealth | null> {
    const runtime = this.runtimes.get(runtimeId);
    if (!runtime) return null;
    return runtime.healthCheck();
  }

  async discoverModels(): Promise<RuntimeModel[]> {
    const allModels: RuntimeModel[] = [];
    for (const runtime of this.runtimes.values()) {
      try {
        allModels.push(...await runtime.listModels());
      } catch { /* skip */ }
    }
    return allModels;
  }

  get size(): number {
    return this.runtimes.size;
  }

  clear(): void {
    this.runtimes.clear();
  }
}

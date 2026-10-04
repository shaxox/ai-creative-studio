/**
 * ModelRegistry — Manages installed AI model descriptors.
 *
 * Models are NOT project assets. They are system-level installed resources.
 * Workflows reference models by modelId, not by raw file paths.
 */

import type { RuntimeModel, RuntimeCapability, RuntimeId } from './types';

export class ModelRegistry {
  private models = new Map<string, RuntimeModel>();

  register(model: RuntimeModel): void {
    this.models.set(model.modelId, model);
  }

  unregister(modelId: string): boolean {
    return this.models.delete(modelId);
  }

  get(modelId: string): RuntimeModel | undefined {
    return this.models.get(modelId);
  }

  has(modelId: string): boolean {
    return this.models.has(modelId);
  }

  listAll(): RuntimeModel[] {
    return Array.from(this.models.values());
  }

  findByCapability(capability: RuntimeCapability): RuntimeModel[] {
    return this.listAll().filter((m) => m.capabilities.includes(capability));
  }

  findByRuntime(runtimeId: RuntimeId): RuntimeModel[] {
    return this.listAll().filter((m) => m.runtimeId === runtimeId);
  }

  /** Validate that a model reference is valid (registered and not invalid). */
  validate(modelId: string): { valid: boolean; error?: string } {
    const model = this.models.get(modelId);
    if (!model) return { valid: false, error: `Model '${modelId}' not found` };
    if (model.status === 'INVALID') return { valid: false, error: `Model '${modelId}' is invalid` };
    if (model.status === 'DISABLED') return { valid: false, error: `Model '${modelId}' is disabled` };
    return { valid: true };
  }

  /** Resolve a model reference to its path (through ModelManager). */
  resolvePath(modelId: string): string | null {
    const model = this.models.get(modelId);
    return model?.pathRef ?? null;
  }

  /** Update the status of a model. */
  updateStatus(modelId: string, status: RuntimeModel['status']): boolean {
    const model = this.models.get(modelId);
    if (!model) return false;
    model.status = status;
    return true;
  }

  /** Update the lifecycle state of a model. */
  updateLifecycleState(modelId: string, state: RuntimeModel['lifecycleState']): boolean {
    const model = this.models.get(modelId);
    if (!model) return false;
    model.lifecycleState = state;
    return true;
  }

  /** Calculate total known disk usage of installed models. */
  calculateDiskUsage(): { totalBytes: number; modelCount: number } {
    let totalBytes = 0;
    let modelCount = 0;
    for (const model of this.models.values()) {
      if (model.status === 'INSTALLED' && model.estimatedSizeBytes) {
        totalBytes += model.estimatedSizeBytes;
        modelCount++;
      }
    }
    return { totalBytes, modelCount };
  }

  get size(): number {
    return this.models.size;
  }

  clear(): void {
    this.models.clear();
  }
}

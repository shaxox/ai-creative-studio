/**
 * FakeRuntime — Phase 5 test/development runtime.
 *
 * Implements the full Runtime interface using FakeWorker.
 * Demonstrates the complete chain:
 * Runtime → WorkerManager → FakeWorker → Fake Result
 */

import type {
  Runtime,
  RuntimeMetadata,
  RuntimeHealth,
  RuntimeModel,
  RuntimeCapability,
  RuntimeRequest,
  RuntimeResult,
  RuntimeStatus,
  OnRuntimeProgress,
} from './types';
import { RuntimeError } from './types';
import { WorkerManager } from './WorkerManager';
import { FakeWorker, type FakeWorkerOptions } from './FakeWorker';

const FAKE_MODELS: RuntimeModel[] = [
  {
    modelId: 'fake-sdxl',
    displayName: 'Fake SDXL',
    runtimeId: 'fake',
    capabilities: ['IMAGE_GENERATION', 'IMAGE_EDITING'],
    format: 'fake',
    version: '1.0.0',
    pathRef: 'models/image/fake-sdxl',
    estimatedSizeBytes: 0,
    estimatedVramBytes: 0,
    status: 'INSTALLED',
    lifecycleState: 'UNLOADED',
    metadata: { description: 'Fake model for testing' },
  },
  {
    modelId: 'fake-video',
    displayName: 'Fake Video Gen',
    runtimeId: 'fake',
    capabilities: ['TEXT_TO_VIDEO', 'IMAGE_TO_VIDEO'],
    format: 'fake',
    version: '1.0.0',
    pathRef: 'models/video/fake-video',
    status: 'INSTALLED',
    lifecycleState: 'UNLOADED',
    metadata: {},
  },
];

export class FakeRuntime implements Runtime {
  readonly metadata: RuntimeMetadata = {
    id: 'fake',
    name: 'Fake Runtime',
    type: 'fake',
    version: '1.0.0',
    description: 'Phase 5 test/dev runtime. No real AI inference.',
    capabilities: [
      'IMAGE_GENERATION',
      'IMAGE_EDITING',
      'IMAGE_UPSCALING',
      'TEXT_TO_VIDEO',
      'IMAGE_TO_VIDEO',
      'TEXT_TO_SPEECH',
      'MUSIC_GENERATION',
      'TEXT_GENERATION',
    ],
  };

  private status: RuntimeStatus = 'STOPPED';
  private workerManager = new WorkerManager();
  private workerId = 'fake-worker-1';
  private workerOptions: FakeWorkerOptions;

  constructor(workerOptions?: FakeWorkerOptions) {
    this.workerOptions = workerOptions ?? {};
  }

  async initialize(): Promise<void> {
    this.status = 'STARTING';
    try {
      const worker = new FakeWorker(this.workerId, this.metadata.id, this.workerOptions);
      this.workerManager.addWorker(worker);
      await this.workerManager.startWorker(this.workerId);
      this.status = 'READY';
    } catch (err) {
      this.status = 'ERROR';
      throw new RuntimeError(
        'RUNTIME_INITIALIZATION_FAILED',
        `Failed to initialize fake runtime: ${err instanceof Error ? err.message : String(err)}`,
        this.metadata.id,
      );
    }
  }

  async healthCheck(): Promise<RuntimeHealth> {
    const workerState = this.workerManager.getWorkerState(this.workerId);
    if (this.status === 'READY' && (workerState === 'READY' || workerState === 'BUSY')) {
      return {
        status: 'HEALTHY',
        runtimeStatus: this.status,
        message: 'Fake runtime is ready',
        checkedAt: new Date().toISOString(),
        latencyMs: 1,
      };
    }
    return {
      status: this.status === 'ERROR' ? 'ERROR' : 'UNAVAILABLE',
      runtimeStatus: this.status,
      message: `Runtime status: ${this.status}, worker: ${workerState ?? 'none'}`,
      checkedAt: new Date().toISOString(),
    };
  }

  async listModels(): Promise<RuntimeModel[]> {
    return [...FAKE_MODELS];
  }

  supportsCapability(capability: RuntimeCapability): boolean {
    return this.metadata.capabilities.includes(capability);
  }

  async execute(
    request: RuntimeRequest,
    onProgress: OnRuntimeProgress,
  ): Promise<RuntimeResult> {
    if (this.status !== 'READY') {
      throw new RuntimeError(
        'RUNTIME_UNAVAILABLE',
        `Fake runtime is not ready (status: ${this.status})`,
        this.metadata.id,
      );
    }

    // Check cancellation
    if (request.context.signal.aborted) {
      throw new RuntimeError('CANCELLED', 'Execution cancelled', this.metadata.id);
    }

    // Listen for cancellation
    const onAbort = () => {
      this.workerManager.cancelRequest(request.requestId, this.workerId);
    };
    request.context.signal.addEventListener('abort', onAbort, { once: true });

    try {
      return await this.workerManager.executeOnWorker(
        this.workerId,
        request,
        onProgress,
      );
    } finally {
      request.context.signal.removeEventListener('abort', onAbort);
    }
  }

  async cancel(requestId: string): Promise<void> {
    this.workerManager.cancelRequest(requestId, this.workerId);
  }

  async shutdown(): Promise<void> {
    this.status = 'STOPPING';
    await this.workerManager.shutdownAll();
    this.status = 'STOPPED';
  }

  getStatus(): RuntimeStatus {
    return this.status;
  }

  /** Expose worker manager for testing. */
  getWorkerManager(): WorkerManager {
    return this.workerManager;
  }
}

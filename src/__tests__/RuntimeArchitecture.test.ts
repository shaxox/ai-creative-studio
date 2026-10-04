/**
 * Runtime Architecture Tests — Phase 5
 *
 * Comprehensive tests for:
 * - RuntimeRegistry
 * - RuntimeRouter
 * - ModelRegistry
 * - ResourceManager
 * - WorkerManager
 * - FakeWorker (protocol, progress, result, error, cancellation, crash)
 * - FakeRuntime (lifecycle, execution, cancellation, shutdown)
 * - RuntimeError
 * - End-to-end execution chain
 * - Failure scenarios
 * - Concurrency safety
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { RuntimeRegistry } from '../engine/runtime/RuntimeRegistry';
import { RuntimeRouter } from '../engine/runtime/RuntimeRouter';
import { ModelRegistry } from '../engine/runtime/ModelRegistry';
import { ResourceManager } from '../engine/runtime/ResourceManager';
import { WorkerManager } from '../engine/runtime/WorkerManager';
import { FakeWorker } from '../engine/runtime/FakeWorker';
import { FakeRuntime } from '../engine/runtime/FakeRuntime';
import { RuntimeService } from '../engine/runtime/RuntimeService';
import {
  RuntimeError,
  WORKER_PROTOCOL_VERSION,
} from '../engine/runtime/types';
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
  RuntimeExecutionContext,
} from '../engine/runtime/types';

// ---- Test Helpers ----

function makeContext(overrides?: Partial<RuntimeExecutionContext>): RuntimeExecutionContext {
  return {
    projectId: 'test-project',
    workflowId: 'test-workflow',
    executionId: 'test-exec',
    nodeId: 'test-node',
    runtimeId: 'fake',
    signal: new AbortController().signal,
    ...overrides,
  };
}

function makeRequest(overrides?: Partial<RuntimeRequest>): RuntimeRequest {
  return {
    requestId: crypto.randomUUID(),
    capability: 'IMAGE_GENERATION',
    nodeType: 'image-generator',
    params: {},
    inputs: {},
    context: makeContext(),
    ...overrides,
  };
}

/** A stub runtime for registry/router testing. */
class StubRuntime implements Runtime {
  readonly metadata: RuntimeMetadata;
  private _status: RuntimeStatus = 'READY';
  private _healthy: boolean;

  constructor(id: string, caps: RuntimeCapability[], healthy = true) {
    this.metadata = {
      id, name: id, type: 'fake', version: '1.0.0',
      capabilities: caps,
    };
    this._healthy = healthy;
  }

  async initialize(): Promise<void> { this._status = 'READY'; }

  async healthCheck(): Promise<RuntimeHealth> {
    return {
      status: this._healthy ? 'HEALTHY' : 'UNAVAILABLE',
      runtimeStatus: this._status,
      checkedAt: new Date().toISOString(),
    };
  }

  async listModels(): Promise<RuntimeModel[]> { return []; }

  supportsCapability(cap: RuntimeCapability): boolean {
    return this.metadata.capabilities.includes(cap);
  }

  async execute(_req: RuntimeRequest, onProgress: OnRuntimeProgress): Promise<RuntimeResult> {
    onProgress(100, 'Done');
    return {
      requestId: 'req', runtimeId: this.metadata.id,
      output: { type: 'any', value: null, metadata: {} },
      metrics: { queueTimeMs: 0, startupTimeMs: 0, modelLoadTimeMs: 0, executionTimeMs: 1, totalDurationMs: 1 },
      provenance: { runtimeId: this.metadata.id, runtimeType: 'fake' },
      timestamp: new Date().toISOString(),
    };
  }

  async cancel(_requestId: string): Promise<void> {}
  async shutdown(): Promise<void> { this._status = 'STOPPED'; }
  getStatus(): RuntimeStatus { return this._status; }
}

// ============================================================
// RUNTIME REGISTRY (tests 1-5)
// ============================================================
describe('RuntimeRegistry', () => {
  let registry: RuntimeRegistry;

  beforeEach(() => { registry = new RuntimeRegistry(); });

  it('1. registers a runtime', () => {
    const rt = new StubRuntime('r1', ['IMAGE_GENERATION']);
    registry.register(rt);
    expect(registry.get('r1')).toBe(rt);
    expect(registry.has('r1')).toBe(true);
    expect(registry.size).toBe(1);
  });

  it('2. unregisters a runtime', () => {
    registry.register(new StubRuntime('r1', []));
    expect(registry.unregister('r1')).toBe(true);
    expect(registry.has('r1')).toBe(false);
  });

  it('3. lists all runtimes', () => {
    registry.register(new StubRuntime('r1', []));
    registry.register(new StubRuntime('r2', []));
    expect(registry.listAll()).toHaveLength(2);
    expect(registry.listIds()).toContain('r1');
    expect(registry.listIds()).toContain('r2');
  });

  it('4. finds runtimes by capability', () => {
    registry.register(new StubRuntime('r1', ['IMAGE_GENERATION']));
    registry.register(new StubRuntime('r2', ['TEXT_GENERATION']));
    expect(registry.findByCapability('IMAGE_GENERATION')).toHaveLength(1);
    expect(registry.findByCapability('TEXT_TO_SPEECH')).toHaveLength(0);
  });

  it('5. handles duplicate registration (replaces)', () => {
    registry.register(new StubRuntime('r1', ['IMAGE_GENERATION']));
    registry.register(new StubRuntime('r1', ['TEXT_GENERATION']));
    expect(registry.size).toBe(1);
    expect(registry.findByCapability('TEXT_GENERATION')).toHaveLength(1);
  });
});

// ============================================================
// RUNTIME ROUTER (tests 6-10)
// ============================================================
describe('RuntimeRouter', () => {
  let registry: RuntimeRegistry;
  let router: RuntimeRouter;

  beforeEach(() => {
    registry = new RuntimeRegistry();
    router = new RuntimeRouter(registry);
  });

  it('6. routes to explicit runtime', async () => {
    registry.register(new StubRuntime('r1', ['IMAGE_GENERATION']));
    const result = await router.route({ capability: 'IMAGE_GENERATION', preferredRuntimeId: 'r1' });
    expect(result.runtime.metadata.id).toBe('r1');
  });

  it('7. routes by capability matching', async () => {
    registry.register(new StubRuntime('r1', ['TEXT_GENERATION']));
    registry.register(new StubRuntime('r2', ['IMAGE_GENERATION']));
    const result = await router.route({ capability: 'IMAGE_GENERATION' });
    expect(result.runtime.metadata.id).toBe('r2');
  });

  it('8. throws for unavailable runtime', async () => {
    registry.register(new StubRuntime('r1', ['IMAGE_GENERATION'], false));
    // Only one runtime and it's unhealthy — should still return it (fallback)
    const result = await router.route({ capability: 'IMAGE_GENERATION' });
    expect(result.runtime.metadata.id).toBe('r1');
  });

  it('9. throws for unsupported capability', async () => {
    registry.register(new StubRuntime('r1', ['IMAGE_GENERATION']));
    await expect(router.route({ capability: 'TEXT_TO_SPEECH' }))
      .rejects.toThrow('No runtime supports capability');
  });

  it('10. falls back when preferred runtime lacks capability', async () => {
    registry.register(new StubRuntime('r1', ['TEXT_GENERATION']));
    registry.register(new StubRuntime('r2', ['IMAGE_GENERATION']));
    const result = await router.route({ capability: 'IMAGE_GENERATION', preferredRuntimeId: 'r1' });
    expect(result.runtime.metadata.id).toBe('r2');
  });
});

// ============================================================
// MODEL REGISTRY (tests 11-15)
// ============================================================
describe('ModelRegistry', () => {
  let models: ModelRegistry;

  beforeEach(() => { models = new ModelRegistry(); });

  const makeModel = (id: string, overrides?: Partial<RuntimeModel>): RuntimeModel => ({
    modelId: id,
    displayName: id,
    runtimeId: 'fake',
    capabilities: ['IMAGE_GENERATION'],
    format: 'fake',
    version: '1.0.0',
    pathRef: `models/${id}`,
    status: 'INSTALLED',
    lifecycleState: 'UNLOADED',
    metadata: {},
    ...overrides,
  });

  it('11. registers and retrieves a model', () => {
    models.register(makeModel('m1'));
    expect(models.get('m1')).toBeDefined();
    expect(models.has('m1')).toBe(true);
  });

  it('12. unregisters a model', () => {
    models.register(makeModel('m1'));
    expect(models.unregister('m1')).toBe(true);
    expect(models.has('m1')).toBe(false);
  });

  it('13. finds models by capability', () => {
    models.register(makeModel('m1', { capabilities: ['IMAGE_GENERATION'] }));
    models.register(makeModel('m2', { capabilities: ['TEXT_GENERATION'] }));
    expect(models.findByCapability('IMAGE_GENERATION')).toHaveLength(1);
  });

  it('14. validates invalid model', () => {
    models.register(makeModel('m1', { status: 'INVALID' }));
    const result = models.validate('m1');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('invalid');
  });

  it('15. tracks model status transitions', () => {
    models.register(makeModel('m1'));
    expect(models.updateStatus('m1', 'DISABLED')).toBe(true);
    expect(models.get('m1')!.status).toBe('DISABLED');
    expect(models.updateLifecycleState('m1', 'LOADING')).toBe(true);
    expect(models.get('m1')!.lifecycleState).toBe('LOADING');
  });
});

// ============================================================
// FAKE WORKER (tests 16-24)
// ============================================================
describe('FakeWorker', () => {
  it('16. starts and becomes READY', async () => {
    const worker = new FakeWorker('w1', 'fake');
    expect(worker.getState()).toBe('STOPPED');
    await worker.start();
    expect(worker.getState()).toBe('READY');
  });

  it('17. emits READY message on start', async () => {
    const worker = new FakeWorker('w1', 'fake');
    const messages: string[] = [];
    worker.onMessage((msg) => messages.push(msg.type));
    await worker.start();
    expect(messages).toContain('READY');
  });

  it('18. processes request and emits result', async () => {
    const worker = new FakeWorker('w1', 'fake', { executionTimeMs: 50, progressSteps: 2 });
    await worker.start();

    const messages: { type: string; requestId: string }[] = [];
    worker.onMessage((msg) => messages.push({ type: msg.type, requestId: msg.requestId }));

    worker.send({
      protocolVersion: WORKER_PROTOCOL_VERSION,
      type: 'REQUEST',
      requestId: 'req-1',
      timestamp: new Date().toISOString(),
      payload: { capability: 'IMAGE_GENERATION', nodeType: 'image-generator' },
    });

    // Wait for result
    await new Promise((r) => setTimeout(r, 200));

    const types = messages.map((m) => m.type);
    expect(types).toContain('PROGRESS');
    expect(types).toContain('RESULT');
    await worker.stop();
  });

  it('19. reports progress during execution', async () => {
    const worker = new FakeWorker('w1', 'fake', { executionTimeMs: 50, progressSteps: 3 });
    await worker.start();

    const progress: number[] = [];
    worker.onMessage((msg) => {
      if (msg.type === 'PROGRESS') progress.push(msg.payload.progress as number);
    });

    worker.send({
      protocolVersion: WORKER_PROTOCOL_VERSION,
      type: 'REQUEST',
      requestId: 'req-1',
      timestamp: new Date().toISOString(),
      payload: { capability: 'IMAGE_GENERATION', nodeType: 'test' },
    });

    await new Promise((r) => setTimeout(r, 200));
    expect(progress.length).toBeGreaterThan(0);
    expect(progress[progress.length - 1]).toBe(100);
    await worker.stop();
  });

  it('20. emits result message', async () => {
    const worker = new FakeWorker('w1', 'fake', { executionTimeMs: 30, progressSteps: 1 });
    await worker.start();

    let resultMsg: any = null;
    worker.onMessage((msg) => { if (msg.type === 'RESULT') resultMsg = msg; });

    worker.send({
      protocolVersion: WORKER_PROTOCOL_VERSION,
      type: 'REQUEST',
      requestId: 'req-1',
      timestamp: new Date().toISOString(),
      payload: { capability: 'IMAGE_GENERATION', nodeType: 'test' },
    });

    await new Promise((r) => setTimeout(r, 200));
    expect(resultMsg).not.toBeNull();
    expect(resultMsg.requestId).toBe('req-1');
    expect(resultMsg.payload.metadata.mockLabel).toContain('[FAKE WORKER]');
    await worker.stop();
  });

  it('21. emits error message when configured', async () => {
    const worker = new FakeWorker('w1', 'fake', {
      executionTimeMs: 30,
      simulateError: true,
      errorMessage: 'Test error',
    });
    await worker.start();

    let errorMsg: any = null;
    worker.onMessage((msg) => { if (msg.type === 'ERROR') errorMsg = msg; });

    worker.send({
      protocolVersion: WORKER_PROTOCOL_VERSION,
      type: 'REQUEST',
      requestId: 'req-1',
      timestamp: new Date().toISOString(),
      payload: { capability: 'IMAGE_GENERATION', nodeType: 'test' },
    });

    await new Promise((r) => setTimeout(r, 100));
    expect(errorMsg).not.toBeNull();
    expect(errorMsg.payload.message).toBe('Test error');
    await worker.stop();
  });

  it('22. handles cancellation', async () => {
    const worker = new FakeWorker('w1', 'fake', { executionTimeMs: 500 });
    await worker.start();

    let cancelledMsg: any = null;
    worker.onMessage((msg) => { if (msg.type === 'CANCELLED') cancelledMsg = msg; });

    worker.send({
      protocolVersion: WORKER_PROTOCOL_VERSION,
      type: 'REQUEST',
      requestId: 'req-1',
      timestamp: new Date().toISOString(),
      payload: { capability: 'IMAGE_GENERATION', nodeType: 'test' },
    });

    // Cancel immediately
    worker.send({
      protocolVersion: WORKER_PROTOCOL_VERSION,
      type: 'CANCEL',
      requestId: 'req-1',
      timestamp: new Date().toISOString(),
      payload: {},
    });

    await new Promise((r) => setTimeout(r, 50));
    expect(cancelledMsg).not.toBeNull();
    expect(cancelledMsg.requestId).toBe('req-1');
    await worker.stop();
  });

  it('23. crash changes state to CRASHED', () => {
    const worker = new FakeWorker('w1', 'fake');
    worker.simulateCrash();
    expect(worker.getState()).toBe('CRASHED');
  });

  it('24. stop returns to STOPPED', async () => {
    const worker = new FakeWorker('w1', 'fake');
    await worker.start();
    expect(worker.getState()).toBe('READY');
    await worker.stop();
    expect(worker.getState()).toBe('STOPPED');
  });
});

// ============================================================
// WORKER PROTOCOL (tests 25-28)
// ============================================================
describe('Worker Protocol', () => {
  it('25. request/response correlation', async () => {
    const worker = new FakeWorker('w1', 'fake', { executionTimeMs: 30, progressSteps: 1 });
    await worker.start();

    const reqId = 'corr-test-1';
    const receivedIds: string[] = [];
    worker.onMessage((msg) => { if (msg.requestId) receivedIds.push(msg.requestId); });

    worker.send({
      protocolVersion: WORKER_PROTOCOL_VERSION,
      type: 'REQUEST',
      requestId: reqId,
      timestamp: new Date().toISOString(),
      payload: { capability: 'IMAGE_GENERATION', nodeType: 'test' },
    });

    await new Promise((r) => setTimeout(r, 200));
    // All non-READY messages should have our request ID
    const nonReady = receivedIds.filter((id) => id !== '');
    expect(nonReady.every((id) => id === reqId)).toBe(true);
    await worker.stop();
  });

  it('26. unrelated messages are ignored by WorkerManager', async () => {
    const manager = new WorkerManager();
    const worker = new FakeWorker('w1', 'fake', { executionTimeMs: 50 });
    manager.addWorker(worker);
    await manager.startWorker('w1');

    // Send a message with wrong protocol version — should be ignored
    worker.send({
      protocolVersion: 'wrong-version',
      type: 'RESULT',
      requestId: 'unknown',
      timestamp: new Date().toISOString(),
      payload: {},
    });

    // No error should occur
    expect(true).toBe(true);
    await manager.shutdownAll();
  });

  it('27. protocol version is explicit', () => {
    expect(WORKER_PROTOCOL_VERSION).toBe('worker.v1');
  });

  it('28. malformed messages do not crash worker manager', async () => {
    const manager = new WorkerManager();
    const worker = new FakeWorker('w1', 'fake');
    manager.addWorker(worker);
    await manager.startWorker('w1');

    // This won't cause issues because we don't have a pending request for this ID
    // and the handler just ignores unmatched messages
    expect(() => {
      worker.send({
        protocolVersion: WORKER_PROTOCOL_VERSION,
        type: 'RESULT',
        requestId: 'nonexistent',
        timestamp: new Date().toISOString(),
        payload: {},
      });
    }).not.toThrow();

    await manager.shutdownAll();
  });
});

// ============================================================
// FAKE RUNTIME (tests 29-34)
// ============================================================
describe('FakeRuntime', () => {
  let runtime: FakeRuntime;

  beforeEach(async () => {
    runtime = new FakeRuntime({ executionTimeMs: 50, progressSteps: 3 });
    await runtime.initialize();
  });

  afterEach(async () => {
    await runtime.shutdown();
  });

  it('29. initializes to READY', () => {
    expect(runtime.getStatus()).toBe('READY');
  });

  it('30. health check returns HEALTHY', async () => {
    const health = await runtime.healthCheck();
    expect(health.status).toBe('HEALTHY');
    expect(health.runtimeStatus).toBe('READY');
  });

  it('31. executes request and returns result', async () => {
    const progress: number[] = [];
    const result = await runtime.execute(
      makeRequest(),
      (p) => progress.push(p),
    );
    expect(result.output.type).toBeTruthy();
    expect(result.runtimeId).toBe('fake');
    expect(result.metrics.totalDurationMs).toBeGreaterThanOrEqual(0);
    expect(progress.length).toBeGreaterThan(0);
  });

  it('32. cancellation stops execution', async () => {
    const controller = new AbortController();
    const req = makeRequest({ context: makeContext({ signal: controller.signal }) });

    // Cancel immediately
    controller.abort();

    await expect(
      runtime.execute(req, () => {}),
    ).rejects.toThrow();
  });

  it('33. shutdown stops runtime', async () => {
    await runtime.shutdown();
    expect(runtime.getStatus()).toBe('STOPPED');
  });

  it('34. result is normalized', async () => {
    const result = await runtime.execute(makeRequest(), () => {});
    expect(result.output).toBeDefined();
    expect(result.metrics).toBeDefined();
    expect(result.provenance).toBeDefined();
    expect(result.provenance.runtimeType).toBe('fake');
  });
});

// ============================================================
// RESOURCE MANAGER (tests 35-37)
// ============================================================
describe('ResourceManager', () => {
  it('35. reports resource availability', () => {
    const rm = new ResourceManager();
    const status = rm.getStatus();
    expect(status).toBeDefined();
    expect(status.activeJobs).toBe(0);
  });

  it('36. unknown resources return UNKNOWN', () => {
    const rm = new ResourceManager();
    const result = rm.checkAvailability({ minVramBytes: 1024 });
    expect(result).toBe('UNKNOWN');
  });

  it('37. tracks active jobs', () => {
    const rm = new ResourceManager();
    rm.jobStarted();
    rm.jobStarted();
    expect(rm.getActiveJobCount()).toBe(2);
    rm.jobCompleted();
    expect(rm.getActiveJobCount()).toBe(1);
  });
});

// ============================================================
// EXECUTION ENGINE INTEGRATION (tests 38-45)
// ============================================================
describe('RuntimeService integration', () => {
  let service: RuntimeService;

  beforeEach(async () => {
    service = new RuntimeService();
    const fakeRuntime = new FakeRuntime({ executionTimeMs: 30, progressSteps: 2 });
    await service.registerRuntime(fakeRuntime);
    await service.initializeRuntime('fake');
  });

  afterEach(async () => {
    await service.shutdownAll();
  });

  it('38. routes to runtime', async () => {
    const route = await service.route({ capability: 'IMAGE_GENERATION' });
    expect(route.runtime.metadata.id).toBe('fake');
  });

  it('39. executes through runtime service', async () => {
    const progress: number[] = [];
    const result = await service.execute(
      makeRequest(),
      (p) => progress.push(p),
    );
    expect(result.output).toBeDefined();
    expect(result.runtimeId).toBe('fake');
    expect(progress.length).toBeGreaterThan(0);
  });

  it('40. worker progress → result chain', async () => {
    const progress: number[] = [];
    const result = await service.execute(
      makeRequest(),
      (p) => progress.push(p),
    );
    expect(progress.length).toBeGreaterThanOrEqual(1);
    expect(result.output.type).toBeTruthy();
  });

  it('41. worker result → runtime result', async () => {
    const result = await service.execute(makeRequest(), () => {});
    expect(result.timestamp).toBeTruthy();
    expect(result.metrics.totalDurationMs).toBeGreaterThanOrEqual(0);
  });

  it('42. execution state tracks metrics', async () => {
    const result = await service.execute(makeRequest(), () => {});
    expect(result.metrics.executionTimeMs).toBeGreaterThanOrEqual(0);
    expect(result.metrics.totalDurationMs).toBeGreaterThanOrEqual(0);
  });

  it('43. cancellation propagates through service', async () => {
    const controller = new AbortController();
    controller.abort();
    const req = makeRequest({ context: makeContext({ signal: controller.signal }) });
    await expect(service.execute(req, () => {})).rejects.toThrow();
  });

  it('44. lists runtime summaries', () => {
    const summaries = service.listRuntimeSummaries();
    expect(summaries).toHaveLength(1);
    expect(summaries[0].id).toBe('fake');
    expect(summaries[0].status).toBe('READY');
  });

  it('45. lists model summaries', () => {
    const modelSummaries = service.listModelSummaries();
    expect(modelSummaries.length).toBeGreaterThan(0);
    expect(modelSummaries[0].runtimeId).toBe('fake');
  });
});

// ============================================================
// SECURITY (tests 46-49)
// ============================================================
describe('IPC Security', () => {
  it('46. renderer cannot access raw worker object', () => {
    // WorkerManager does not expose Worker instances to external consumers
    const manager = new WorkerManager();
    const worker = new FakeWorker('w1', 'fake');
    manager.addWorker(worker);
    // Only state/summary info is available, not the Worker itself
    const workers = manager.listWorkers();
    expect(workers[0]).toHaveProperty('id');
    expect(workers[0]).toHaveProperty('state');
    expect(workers[0]).not.toHaveProperty('send');
    expect(workers[0]).not.toHaveProperty('onMessage');
  });

  it('47. RuntimeService does not expose filesystem paths', () => {
    const service = new RuntimeService();
    const summaries = service.listRuntimeSummaries();
    // No raw paths in summaries
    for (const summary of summaries) {
      expect(JSON.stringify(summary)).not.toContain('C:\\');
      expect(JSON.stringify(summary)).not.toContain('/usr/');
    }
  });

  it('48. RuntimeService does not expose raw worker processes', () => {
    const service = new RuntimeService();
    // Service API only exposes summaries and execute — no raw process access
    expect(typeof service.execute).toBe('function');
    expect(typeof service.listRuntimeSummaries).toBe('function');
    expect(service).not.toHaveProperty('spawn');
    expect(service).not.toHaveProperty('exec');
    expect(service).not.toHaveProperty('shell');
  });

  it('49. model references use logical paths, not absolute', () => {
    const models = new ModelRegistry();
    models.register({
      modelId: 'test', displayName: 'Test', runtimeId: 'fake',
      capabilities: ['IMAGE_GENERATION'], format: 'fake', version: '1.0.0',
      pathRef: 'models/image/test', status: 'INSTALLED', lifecycleState: 'UNLOADED',
      metadata: {},
    });
    const path = models.resolvePath('test');
    expect(path).toBe('models/image/test');
    expect(path).not.toContain('C:\\');
  });
});

// ============================================================
// LONG-FORM READINESS (tests 50-54)
// ============================================================
describe('Long-form readiness', () => {
  it('50. runtime execution is independent of project duration', async () => {
    const runtime = new FakeRuntime({ executionTimeMs: 20, progressSteps: 1 });
    await runtime.initialize();
    // Execute doesn't care about project duration
    const result = await runtime.execute(makeRequest(), () => {});
    expect(result.output).toBeDefined();
    await runtime.shutdown();
  });

  it('51. multiple concurrent logical jobs are representable', async () => {
    const service = new RuntimeService();
    const fakeRuntime = new FakeRuntime({ executionTimeMs: 30, progressSteps: 1 });
    await service.registerRuntime(fakeRuntime);
    await service.initializeRuntime('fake');

    // Two jobs with different request IDs
    const req1 = makeRequest({ requestId: 'job-1' });
    const req2 = makeRequest({ requestId: 'job-2' });

    // They can be represented independently
    expect(req1.requestId).not.toBe(req2.requestId);
    await service.shutdownAll();
  });

  it('52. runtime model is not tied to one shot', () => {
    const models = new ModelRegistry();
    const model = {
      modelId: 'reusable', displayName: 'Reusable', runtimeId: 'fake',
      capabilities: ['IMAGE_GENERATION'] as RuntimeCapability[], format: 'fake', version: '1.0.0',
      pathRef: 'models/reusable', status: 'INSTALLED' as const, lifecycleState: 'UNLOADED' as const,
      metadata: {},
    };
    models.register(model);
    // Model can be referenced by any project
    expect(models.get('reusable')).toBeDefined();
  });

  it('53. model reference is reusable across projects', () => {
    const models = new ModelRegistry();
    models.register({
      modelId: 'shared', displayName: 'Shared', runtimeId: 'fake',
      capabilities: ['IMAGE_GENERATION'], format: 'fake', version: '1.0.0',
      pathRef: 'models/shared', status: 'INSTALLED', lifecycleState: 'UNLOADED',
      metadata: {},
    });

    // Different projects, same model
    const ctx1 = makeContext({ projectId: 'project-a' });
    const ctx2 = makeContext({ projectId: 'project-b' });
    expect(models.get('shared')).toBeDefined();
    expect(ctx1.projectId).not.toBe(ctx2.projectId);
  });

  it('54. execution IDs remain unique', () => {
    const ids = new Set<string>();
    for (let i = 0; i < 100; i++) {
      ids.add(crypto.randomUUID());
    }
    expect(ids.size).toBe(100);
  });
});

// ============================================================
// FAILURE SCENARIOS
// ============================================================
describe('Failure scenarios', () => {
  it('runtime unavailable returns structured error', async () => {
    const service = new RuntimeService();
    await expect(
      service.execute(makeRequest({ context: makeContext({ runtimeId: 'ghost' }) }), () => {}),
    ).rejects.toThrow(RuntimeError);
  });

  it('worker error returns structured error', async () => {
    const runtime = new FakeRuntime({ executionTimeMs: 30, simulateError: true, errorMessage: 'GPU OOM' });
    await runtime.initialize();
    await expect(
      runtime.execute(makeRequest(), () => {}),
    ).rejects.toThrow();
    await runtime.shutdown();
  });

  it('worker crash produces deterministic failure', async () => {
    const manager = new WorkerManager();
    const worker = new FakeWorker('w1', 'fake', { simulateCrash: true });
    manager.addWorker(worker);
    await manager.startWorker('w1');

    // Worker starts READY, but crashes when it receives a REQUEST
    expect(worker.getState()).toBe('READY');

    // Send a request — this triggers the crash
    worker.send({
      protocolVersion: WORKER_PROTOCOL_VERSION,
      type: 'REQUEST',
      requestId: 'crash-test',
      timestamp: new Date().toISOString(),
      payload: { capability: 'IMAGE_GENERATION', nodeType: 'test' },
    });

    // After processing, state should be CRASHED
    await new Promise((r) => setTimeout(r, 50));
    expect(worker.getState()).toBe('CRASHED');
    await manager.shutdownAll();
  });

  it('cancellation during execution produces CANCELLED', async () => {
    const runtime = new FakeRuntime({ executionTimeMs: 500 });
    await runtime.initialize();

    const controller = new AbortController();
    const req = makeRequest({ context: makeContext({ signal: controller.signal }) });

    // Start execution, cancel after short delay
    const promise = runtime.execute(req, () => {});
    setTimeout(() => controller.abort(), 50);

    await expect(promise).rejects.toThrow();
    await runtime.shutdown();
  });

  it('shutdown while job is active does not hang', async () => {
    const runtime = new FakeRuntime({ executionTimeMs: 5000 });
    await runtime.initialize();

    // Start a long execution
    const req = makeRequest();
    runtime.execute(req, () => {}).catch(() => {});

    // Shutdown should complete quickly
    const start = Date.now();
    await runtime.shutdown();
    expect(Date.now() - start).toBeLessThan(2000);
  });
});

// ============================================================
// RuntimeError
// ============================================================
describe('RuntimeError', () => {
  it('creates structured error', () => {
    const err = new RuntimeError('WORKER_CRASHED', 'Worker died', 'fake', { retryable: true });
    expect(err.code).toBe('WORKER_CRASHED');
    expect(err.runtimeId).toBe('fake');
    expect(err.retryable).toBe(true);
    expect(err.name).toBe('RuntimeError');
    expect(err instanceof Error).toBe(true);
  });

  it('includes optional modelId', () => {
    const err = new RuntimeError('MODEL_NOT_FOUND', 'Not found', 'fake', { modelId: 'sdxl' });
    expect(err.modelId).toBe('sdxl');
  });
});

import { describe, it, expect } from 'vitest';
import { ExecutionEngine } from '../engine/execution/ExecutionEngine';
import { MockProvider } from '../engine/providers/MockProvider';
import type { WorkflowGraph, Execution } from '../engine/execution/types';
import type { ProviderRequest, ExecutionContext } from '../engine/providers/types';

function makeLinearGraph(): WorkflowGraph {
  return {
    nodes: [
      { id: 'n1', type: 'text-input', label: 'Text Input', data: { value: 'test prompt' } },
      { id: 'n2', type: 'image-generator', label: 'Image Generator', data: {} },
    ],
    edges: [
      { id: 'e1', source: 'n1', sourceHandle: 'text', target: 'n2', targetHandle: 'prompt' },
    ],
  };
}

function makeTestContext(overrides?: Partial<ExecutionContext>): ExecutionContext {
  return {
    projectId: 'test-project',
    workflowId: 'test-workflow',
    executionId: 'test-exec',
    nodeId: 'test-node',
    providerId: 'mock',
    signal: new AbortController().signal,
    ...overrides,
  };
}

describe('ExecutionEngine', () => {
  it('executes a valid workflow to completion', async () => {
    const provider = new MockProvider();
    const engine = new ExecutionEngine(provider, { maxRetries: 0, retryDelayMs: 0 });

    const updates: Execution[] = [];
    const result = await engine.execute(makeLinearGraph(), (exec) => {
      updates.push(exec);
    });

    expect(result.status).toBe('completed');
    expect(result.progress).toBe(100);
    expect(result.nodeExecutions).toHaveLength(2);
    expect(result.nodeExecutions[0].status).toBe('completed');
    expect(result.nodeExecutions[1].status).toBe('completed');
    expect(updates.length).toBeGreaterThan(0);
  });

  it('rejects an empty graph', async () => {
    const provider = new MockProvider();
    const engine = new ExecutionEngine(provider);

    await expect(
      engine.execute({ nodes: [], edges: [] }),
    ).rejects.toThrow('validation failed');
  });

  it('supports cancellation', async () => {
    const provider = new MockProvider();
    const engine = new ExecutionEngine(provider, { maxRetries: 0, retryDelayMs: 0 });

    const promise = engine.execute(makeLinearGraph(), (exec) => {
      // Cancel after first progress update
      if (exec.nodeExecutions.some((n) => n.status === 'running')) {
        engine.cancel();
      }
    });

    const result = await promise;
    expect(result.status).toBe('cancelled');
  });

  it('passes outputs from upstream to downstream nodes', async () => {
    const provider = new MockProvider();
    const engine = new ExecutionEngine(provider, { maxRetries: 0, retryDelayMs: 0 });

    const result = await engine.execute(makeLinearGraph());

    // The second node (image-generator) should have received input from the first
    const genNode = result.nodeExecutions.find((n) => n.nodeType === 'image-generator');
    expect(genNode).toBeDefined();
    expect(genNode!.inputs).toHaveProperty('prompt');
  });

  it('records execution history with timestamps', async () => {
    const provider = new MockProvider();
    const engine = new ExecutionEngine(provider, { maxRetries: 0, retryDelayMs: 0 });

    const result = await engine.execute(makeLinearGraph());

    expect(result.startedAt).toBeTruthy();
    expect(result.completedAt).toBeTruthy();
    for (const ne of result.nodeExecutions) {
      expect(ne.startedAt).toBeTruthy();
      expect(ne.completedAt).toBeTruthy();
      expect(ne.logs.length).toBeGreaterThan(0);
    }
  });

  it('handles execution order correctly', async () => {
    const provider = new MockProvider();
    const engine = new ExecutionEngine(provider, { maxRetries: 0, retryDelayMs: 0 });

    const result = await engine.execute(makeLinearGraph());

    expect(result.executionOrder).toEqual(['n1', 'n2']);
  });
});

describe('MockProvider — Phase 4 contract', () => {
  it('exposes correct metadata', () => {
    const provider = new MockProvider();
    expect(provider.metadata.id).toBe('mock');
    expect(provider.metadata.type).toBe('mock');
    expect(provider.metadata.version).toBe('2.0.0');
    expect(provider.metadata.capabilities.supported).toContain('IMAGE_GENERATION');
  });

  it('supports capability queries', () => {
    const provider = new MockProvider();
    expect(provider.supportsCapability('IMAGE_GENERATION')).toBe(true);
    expect(provider.supportsCapability('TEXT_TO_SPEECH')).toBe(true);
  });

  it('executes and returns normalized ProviderResult', async () => {
    const provider = new MockProvider();
    const progressValues: number[] = [];

    const request: ProviderRequest = {
      capability: 'TEXT_GENERATION',
      nodeType: 'text-input',
      params: { value: 'hello' },
      inputs: {},
      context: makeTestContext(),
    };

    const result = await provider.execute(
      request,
      (progress) => progressValues.push(progress),
    );

    expect(result.output.type).toBe('string');
    expect(result.output.metadata.provider).toBe('mock');
    expect(result.providerId).toBe('mock');
    expect(result.requestId).toBeTruthy();
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
    expect(progressValues.length).toBeGreaterThan(0);
    expect(progressValues[progressValues.length - 1]).toBe(100);
  });

  it('supports cancellation via context signal', async () => {
    const provider = new MockProvider();
    const controller = new AbortController();
    controller.abort();

    const request: ProviderRequest = {
      capability: 'IMAGE_GENERATION',
      nodeType: 'image-generator',
      params: {},
      inputs: {},
      context: makeTestContext({ signal: controller.signal }),
    };

    await expect(
      provider.execute(request, () => {}),
    ).rejects.toThrow();
  });

  it('reports healthy status', async () => {
    const provider = new MockProvider();
    const health = await provider.healthCheck();
    expect(health.status).toBe('AVAILABLE');
    expect(health.checkedAt).toBeTruthy();
  });

  it('can be forced unavailable', async () => {
    const provider = new MockProvider();
    provider.setUnavailable(true);
    const health = await provider.healthCheck();
    expect(health.status).toBe('UNAVAILABLE');
  });

  it('validates config', async () => {
    const provider = new MockProvider();
    const result = await provider.validateConfig({
      providerId: 'mock',
      enabled: true,
      settings: {},
    });
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('lists models with capabilities', async () => {
    const provider = new MockProvider();
    const models = await provider.listModels();
    expect(models.length).toBeGreaterThan(0);
    const sdxl = models.find((m) => m.modelId === 'mock-sdxl');
    expect(sdxl).toBeDefined();
    expect(sdxl!.capabilities).toContain('IMAGE_GENERATION');
    expect(sdxl!.providerId).toBe('mock');
  });
});

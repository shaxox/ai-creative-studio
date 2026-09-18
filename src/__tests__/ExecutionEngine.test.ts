import { describe, it, expect } from 'vitest';
import { ExecutionEngine } from '../engine/execution/ExecutionEngine';
import { MockProvider } from '../engine/providers/MockProvider';
import type { WorkflowGraph, Execution } from '../engine/execution/types';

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

describe('MockProvider', () => {
  it('implements the Provider interface', () => {
    const provider = new MockProvider();
    expect(provider.info.id).toBe('mock');
    expect(provider.canExecute('text-input')).toBe(true);
    expect(provider.canExecute('anything')).toBe(true);
  });

  it('executes and reports progress', async () => {
    const provider = new MockProvider();
    const progressValues: number[] = [];
    const controller = new AbortController();

    const result = await provider.execute(
      { nodeType: 'text-input', params: { value: 'hello' }, inputs: {} },
      (progress) => progressValues.push(progress),
      controller.signal,
    );

    expect(result.type).toBe('string');
    expect(result.metadata.provider).toBe('mock');
    expect(progressValues.length).toBeGreaterThan(0);
    expect(progressValues[progressValues.length - 1]).toBe(100);
  });

  it('supports cancellation via AbortSignal', async () => {
    const provider = new MockProvider();
    const controller = new AbortController();

    // Cancel immediately
    controller.abort();

    await expect(
      provider.execute(
        { nodeType: 'image-generator', params: {}, inputs: {} },
        () => {},
        controller.signal,
      ),
    ).rejects.toThrow();
  });
});

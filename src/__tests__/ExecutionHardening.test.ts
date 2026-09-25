import { describe, it, expect } from 'vitest';
import { ExecutionEngine } from '../engine/execution/ExecutionEngine';
import { validateGraph, resolveExecutionOrder } from '../engine/execution/GraphValidator';
import type {
  Provider,
  ProviderMetadata,
  ProviderHealth,
  ProviderConfig,
  ModelDescriptor,
  ProviderCapability,
  ProviderRequest,
  ProviderResult,
  OnProgress,
} from '../engine/providers/types';
import type { WorkflowGraph } from '../engine/execution/types';

// ============================================================
// Helper: a provider that fails on specific node types
// ============================================================
class FailingProvider implements Provider {
  readonly metadata: ProviderMetadata = {
    id: 'failing',
    name: 'Failing Provider',
    type: 'mock',
    version: '1.0.0',
    capabilities: { supported: [] },
  };

  private failOnTypes: Set<string>;

  constructor(failOnTypes: string[]) {
    this.failOnTypes = new Set(failOnTypes);
  }

  async healthCheck(): Promise<ProviderHealth> {
    return { status: 'AVAILABLE', checkedAt: new Date().toISOString() };
  }

  async validateConfig(_config: ProviderConfig): Promise<{ valid: boolean; errors: string[] }> {
    return { valid: true, errors: [] };
  }

  async listModels(): Promise<ModelDescriptor[]> {
    return [];
  }

  supportsCapability(_cap: ProviderCapability): boolean {
    return true;
  }

  async execute(
    request: ProviderRequest,
    onProgress: OnProgress,
  ): Promise<ProviderResult> {
    if (request.context.signal.aborted) throw new DOMException('Aborted', 'AbortError');

    // Simulate a tiny delay
    await new Promise((r) => setTimeout(r, 10));

    if (this.failOnTypes.has(request.nodeType)) {
      throw new Error(`Simulated failure for ${request.nodeType}`);
    }

    onProgress(100, 'Done');
    return {
      output: {
        type: 'any',
        value: `output-of-${request.nodeType}`,
        metadata: { nodeType: request.nodeType },
      },
      requestId: crypto.randomUUID(),
      providerId: 'failing',
      durationMs: 10,
      timestamp: new Date().toISOString(),
    };
  }
}

// ============================================================
// Graphs
// ============================================================

/** Branching: Prompt feeds Image Gen AND Script Gen independently. */
function makeBranchingGraph(): WorkflowGraph {
  return {
    nodes: [
      { id: 'prompt', type: 'text-input', label: 'Prompt', data: { value: 'test' } },
      { id: 'image-gen', type: 'image-generator', label: 'Image Gen', data: {} },
      { id: 'script-gen', type: 'script-generator', label: 'Script Gen', data: {} },
      { id: 'output', type: 'output', label: 'Output', data: {} },
    ],
    edges: [
      { id: 'e1', source: 'prompt', sourceHandle: 'text', target: 'image-gen', targetHandle: 'prompt' },
      { id: 'e2', source: 'prompt', sourceHandle: 'text', target: 'script-gen', targetHandle: 'prompt' },
      { id: 'e3', source: 'image-gen', sourceHandle: 'image', target: 'output', targetHandle: 'image' },
      { id: 'e4', source: 'script-gen', sourceHandle: 'script', target: 'output', targetHandle: 'script' },
    ],
  };
}

/** Linear 4-node chain. */
function makeLinearChain(): WorkflowGraph {
  return {
    nodes: [
      { id: 'a', type: 'text-input', label: 'Text Input', data: { value: 'hello' } },
      { id: 'b', type: 'processor', label: 'Processor', data: {} },
      { id: 'c', type: 'upscaler', label: 'Upscaler', data: {} },
      { id: 'd', type: 'output', label: 'Output', data: {} },
    ],
    edges: [
      { id: 'e1', source: 'a', sourceHandle: 'out', target: 'b', targetHandle: 'in' },
      { id: 'e2', source: 'b', sourceHandle: 'out', target: 'c', targetHandle: 'in' },
      { id: 'e3', source: 'c', sourceHandle: 'out', target: 'd', targetHandle: 'in' },
    ],
  };
}

/** Cyclic graph. */
function makeCyclicGraph(): WorkflowGraph {
  return {
    nodes: [
      { id: 'a', type: 'a', label: 'A', data: {} },
      { id: 'b', type: 'b', label: 'B', data: {} },
    ],
    edges: [
      { id: 'e1', source: 'a', sourceHandle: 'out', target: 'b', targetHandle: 'in' },
      { id: 'e2', source: 'b', sourceHandle: 'out', target: 'a', targetHandle: 'in' },
    ],
  };
}

// ============================================================
// 1. BRANCHING GRAPH
// ============================================================
describe('Branching graph', () => {
  it('recognizes independent branches in execution order', () => {
    const graph = makeBranchingGraph();
    const order = resolveExecutionOrder(graph);

    // Prompt must come first
    expect(order[0]).toBe('prompt');

    // image-gen and script-gen are both after prompt but independent
    const imgIdx = order.indexOf('image-gen');
    const scriptIdx = order.indexOf('script-gen');
    expect(imgIdx).toBeGreaterThan(0);
    expect(scriptIdx).toBeGreaterThan(0);

    // output must come after both
    const outputIdx = order.indexOf('output');
    expect(outputIdx).toBeGreaterThan(imgIdx);
    expect(outputIdx).toBeGreaterThan(scriptIdx);
  });

  it('executes all branches to completion', async () => {
    const provider = new FailingProvider([]); // no failures, fast 10ms delay
    const engine = new ExecutionEngine(provider, { maxRetries: 0, retryDelayMs: 0 });
    const result = await engine.execute(makeBranchingGraph());

    expect(result.status).toBe('completed');
    expect(result.nodeExecutions).toHaveLength(4);
    expect(result.nodeExecutions.every((n) => n.status === 'completed')).toBe(true);
  });
});

// ============================================================
// 2. PARALLEL-READY ARCHITECTURE
// ============================================================
describe('Parallel-ready architecture', () => {
  it('topological sort groups independent nodes adjacently', () => {
    const graph = makeBranchingGraph();
    const order = resolveExecutionOrder(graph);

    // image-gen and script-gen should both appear between prompt and output
    const promptIdx = order.indexOf('prompt');
    const outputIdx = order.indexOf('output');
    const imgIdx = order.indexOf('image-gen');
    const scriptIdx = order.indexOf('script-gen');

    expect(imgIdx).toBeGreaterThan(promptIdx);
    expect(imgIdx).toBeLessThan(outputIdx);
    expect(scriptIdx).toBeGreaterThan(promptIdx);
    expect(scriptIdx).toBeLessThan(outputIdx);
  });

  // NOTE: This test documents where parallelism will be added.
  // The engine currently executes sequentially but the topological
  // order correctly identifies nodes at the same "level" that
  // could run in parallel.
  it('identifies nodes that could run in parallel (same level)', () => {
    const graph = makeBranchingGraph();
    const order = resolveExecutionOrder(graph);

    // Both image-gen and script-gen have in-degree 0 after prompt completes
    // They are at the same topological level
    const imgIdx = order.indexOf('image-gen');
    const scriptIdx = order.indexOf('script-gen');

    // They should be adjacent in the order (both have same in-degree after prompt)
    expect(Math.abs(imgIdx - scriptIdx)).toBe(1);
  });
});

// ============================================================
// 3. DATA FLOW
// ============================================================
describe('Data flow', () => {
  it('passes output from each stage to the next in a chain', async () => {
    const provider = new FailingProvider([]); // no failures, just track data
    const engine = new ExecutionEngine(provider, { maxRetries: 0, retryDelayMs: 0 });

    const result = await engine.execute(makeLinearChain());

    expect(result.status).toBe('completed');

    // Node b (processor) should have received input from node a (text-input)
    const nodeB = result.nodeExecutions.find((n) => n.nodeId === 'b')!;
    expect(nodeB.inputs).toHaveProperty('in');
    expect(nodeB.inputs['in'].value).toBe('output-of-text-input');

    // Node c (upscaler) should have received input from node b (processor)
    const nodeC = result.nodeExecutions.find((n) => n.nodeId === 'c')!;
    expect(nodeC.inputs).toHaveProperty('in');
    expect(nodeC.inputs['in'].value).toBe('output-of-processor');

    // Node d (output) should have received input from node c (upscaler)
    const nodeD = result.nodeExecutions.find((n) => n.nodeId === 'd')!;
    expect(nodeD.inputs).toHaveProperty('in');
    expect(nodeD.inputs['in'].value).toBe('output-of-upscaler');
  });
});

// ============================================================
// 4. FAILURE PROPAGATION
// ============================================================
describe('Failure propagation', () => {
  it('skips dependent nodes when upstream fails', async () => {
    // Fail the processor — upscaler and output should be skipped
    const provider = new FailingProvider(['processor']);
    const engine = new ExecutionEngine(provider, { maxRetries: 0, retryDelayMs: 0 });

    const result = await engine.execute(makeLinearChain());

    expect(result.status).toBe('failed');

    const nodeA = result.nodeExecutions.find((n) => n.nodeId === 'a')!;
    const nodeB = result.nodeExecutions.find((n) => n.nodeId === 'b')!;
    const nodeC = result.nodeExecutions.find((n) => n.nodeId === 'c')!;
    const nodeD = result.nodeExecutions.find((n) => n.nodeId === 'd')!;

    expect(nodeA.status).toBe('completed');
    expect(nodeB.status).toBe('failed');
    expect(nodeC.status).toBe('skipped');
    expect(nodeD.status).toBe('skipped');
  });

  it('continues independent branches when one branch fails', async () => {
    // In branching graph: fail image-gen but script-gen should still run
    const provider = new FailingProvider(['image-generator']);
    const engine = new ExecutionEngine(provider, { maxRetries: 0, retryDelayMs: 0 });

    const result = await engine.execute(makeBranchingGraph());

    const prompt = result.nodeExecutions.find((n) => n.nodeId === 'prompt')!;
    const imageGen = result.nodeExecutions.find((n) => n.nodeId === 'image-gen')!;
    const scriptGen = result.nodeExecutions.find((n) => n.nodeId === 'script-gen')!;
    const output = result.nodeExecutions.find((n) => n.nodeId === 'output')!;

    expect(prompt.status).toBe('completed');
    expect(imageGen.status).toBe('failed');
    expect(scriptGen.status).toBe('completed'); // independent branch runs
    expect(output.status).toBe('skipped'); // depends on failed image-gen
    expect(result.status).toBe('failed'); // overall is failed
  });
});

// ============================================================
// 5. CANCELLATION
// ============================================================
describe('Cancellation', () => {
  it('cancellation during execution marks remaining as cancelled', async () => {
    const provider = new FailingProvider([]);
    const engine = new ExecutionEngine(provider, { maxRetries: 0, retryDelayMs: 0 });

    let cancelledAfterFirstNode = false;
    const result = await engine.execute(makeLinearChain(), (exec) => {
      // Cancel after the first node completes
      const completedCount = exec.nodeExecutions.filter(
        (n) => n.status === 'completed',
      ).length;
      if (completedCount >= 1 && !cancelledAfterFirstNode) {
        cancelledAfterFirstNode = true;
        engine.cancel();
      }
    });

    expect(result.status).toBe('cancelled');
    // At least one node should be completed
    expect(result.nodeExecutions.some((n) => n.status === 'completed')).toBe(true);
    // Some nodes should be cancelled or pending
    expect(
      result.nodeExecutions.some(
        (n) => n.status === 'cancelled' || n.status === 'pending',
      ),
    ).toBe(true);
  });

  it('cancellation before any node runs', async () => {
    const provider = new FailingProvider([]);
    const engine = new ExecutionEngine(provider, { maxRetries: 0, retryDelayMs: 0 });

    // Cancel immediately on first update
    const result = await engine.execute(makeLinearChain(), () => {
      engine.cancel();
    });

    expect(result.status).toBe('cancelled');
  });
});

// ============================================================
// 6. RETRY
// ============================================================
describe('Retry', () => {
  it('retries a failed node the configured number of times', async () => {
    const provider = new FailingProvider(['processor']);
    const engine = new ExecutionEngine(provider, { maxRetries: 2, retryDelayMs: 0 });

    const result = await engine.execute(makeLinearChain());

    const nodeB = result.nodeExecutions.find((n) => n.nodeId === 'b')!;
    expect(nodeB.status).toBe('failed');
    expect(nodeB.attempts).toBe(3); // 1 initial + 2 retries
  });
});

// ============================================================
// 7. CYCLE DETECTION
// ============================================================
describe('Cycle detection', () => {
  it('rejects cyclic graphs before execution', async () => {
    const provider = new FailingProvider([]);
    const engine = new ExecutionEngine(provider);

    await expect(engine.execute(makeCyclicGraph())).rejects.toThrow('cycle');
  });

  it('validation identifies the cycle', () => {
    const result = validateGraph(makeCyclicGraph());
    expect(result.valid).toBe(false);
    expect(result.errors[0].type).toBe('cycle');
    expect(result.errors[0].nodeIds).toBeDefined();
    expect(result.errors[0].nodeIds!.length).toBeGreaterThan(0);
  });
});

// ============================================================
// 8. EXECUTION STATE CONSISTENCY
// ============================================================
describe('Execution state consistency', () => {
  it('every execution ends in a terminal state', async () => {
    const provider = new FailingProvider([]);
    const engine = new ExecutionEngine(provider, { maxRetries: 0, retryDelayMs: 0 });

    const result = await engine.execute(makeLinearChain());

    const terminalStates = ['completed', 'failed', 'cancelled'];
    expect(terminalStates).toContain(result.status);
    expect(result.completedAt).toBeTruthy();
  });

  it('every node ends in a terminal state', async () => {
    const provider = new FailingProvider([]);
    const engine = new ExecutionEngine(provider, { maxRetries: 0, retryDelayMs: 0 });

    const result = await engine.execute(makeLinearChain());

    const terminalNodeStates = ['completed', 'failed', 'cancelled', 'skipped'];
    for (const ne of result.nodeExecutions) {
      expect(terminalNodeStates).toContain(ne.status);
    }
  });

  it('failed execution still ends in a terminal state', async () => {
    const provider = new FailingProvider(['processor']);
    const engine = new ExecutionEngine(provider, { maxRetries: 0, retryDelayMs: 0 });

    const result = await engine.execute(makeLinearChain());

    expect(result.status).toBe('failed');
    expect(result.completedAt).toBeTruthy();
    expect(result.error).toBeTruthy();
  });

  it('no execution is left in running/pending status', async () => {
    const provider = new FailingProvider([]); // fast provider for 4-node graph
    const engine = new ExecutionEngine(provider, { maxRetries: 0, retryDelayMs: 0 });

    const result = await engine.execute(makeBranchingGraph());

    expect(result.status).not.toBe('running');
    expect(result.status).not.toBe('pending');
    for (const ne of result.nodeExecutions) {
      expect(ne.status).not.toBe('running');
      expect(ne.status).not.toBe('pending');
      expect(ne.status).not.toBe('queued');
    }
  });
});

// ============================================================
// 9. PROVIDER BOUNDARY
// ============================================================
describe('Provider boundary', () => {
  it('engine uses only the Provider interface, not MockProvider specifics', async () => {
    // Use the custom FailingProvider (not MockProvider) to prove the engine
    // doesn't depend on any MockProvider-specific behavior
    const provider = new FailingProvider([]);
    const engine = new ExecutionEngine(provider, { maxRetries: 0, retryDelayMs: 0 });

    const result = await engine.execute(makeLinearChain());
    expect(result.status).toBe('completed');
    expect(result.nodeExecutions.every((n) => n.status === 'completed')).toBe(true);
  });

  it('engine works with any provider that implements the interface', async () => {
    // Minimal inline provider using Phase 4 contract
    const minimalProvider: Provider = {
      metadata: {
        id: 'min', name: 'Minimal', type: 'mock', version: '0',
        capabilities: { supported: [] },
      },
      healthCheck: async () => ({ status: 'AVAILABLE', checkedAt: new Date().toISOString() }),
      validateConfig: async () => ({ valid: true, errors: [] }),
      listModels: async () => [],
      supportsCapability: () => true,
      execute: async (_request, onProgress) => {
        onProgress(100);
        return {
          output: { type: 'any', value: 'result', metadata: {} },
          requestId: 'req',
          providerId: 'min',
          durationMs: 0,
          timestamp: new Date().toISOString(),
        };
      },
    };

    const engine = new ExecutionEngine(minimalProvider, { maxRetries: 0, retryDelayMs: 0 });
    const graph: WorkflowGraph = {
      nodes: [{ id: 'x', type: 'x', label: 'X', data: {} }],
      edges: [],
    };

    const result = await engine.execute(graph);
    expect(result.status).toBe('completed');
  });
});

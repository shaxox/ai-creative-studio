/**
 * ExecutionEngine — Runs a workflow graph through a provider.
 * 
 * Responsibilities:
 * - Validate the graph (no cycles, no empty graph)
 * - Resolve dependency order (topological sort)
 * - Execute nodes sequentially in dependency order
 * - Pass outputs from upstream nodes as inputs to downstream nodes
 * - Track per-node progress, logs, and status
 * - Support cancellation via AbortController
 * - Support retry on failure
 * - Report overall execution progress
 * 
 * The engine is provider-agnostic. It delegates actual node
 * execution to whatever Provider is injected.
 */

import type { Provider, ProviderOutput } from '../providers/types';
import type {
  WorkflowGraph,
  Execution,
  NodeExecution,
  LogEntry,
} from './types';
import { validateGraph, resolveExecutionOrder } from './GraphValidator';

/** Callback for execution state changes. */
export type OnExecutionUpdate = (execution: Execution) => void;

/** Configuration for the execution engine. */
export interface ExecutionConfig {
  maxRetries: number;
  retryDelayMs: number;
}

const DEFAULT_CONFIG: ExecutionConfig = {
  maxRetries: 2,
  retryDelayMs: 1000,
};

export class ExecutionEngine {
  private provider: Provider;
  private config: ExecutionConfig;
  private abortController: AbortController | null = null;

  constructor(provider: Provider, config: Partial<ExecutionConfig> = {}) {
    this.provider = provider;
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Execute a workflow graph.
   * 
   * @param graph - The workflow graph to execute
   * @param onUpdate - Called whenever execution state changes
   * @returns The final Execution result
   */
  async execute(
    graph: WorkflowGraph,
    onUpdate?: OnExecutionUpdate,
  ): Promise<Execution> {
    // 1. Validate
    const validation = validateGraph(graph);
    if (!validation.valid) {
      const errorMsg = validation.errors.map((e) => e.message).join('; ');
      throw new Error(`Workflow validation failed: ${errorMsg}`);
    }

    // 2. Resolve execution order
    const executionOrder = resolveExecutionOrder(graph);

    // 3. Create execution record
    const execution: Execution = {
      id: crypto.randomUUID(),
      workflowId: graph.nodes.length > 0 ? 'workflow' : '',
      status: 'running',
      startedAt: new Date().toISOString(),
      completedAt: null,
      nodeExecutions: this.createNodeExecutions(graph, executionOrder),
      executionOrder,
      progress: 0,
      error: null,
    };

    // 4. Set up cancellation
    this.abortController = new AbortController();

    // 5. Build edge map (source → outputs, target → inputs)
    const edgeMap = this.buildEdgeMap(graph);

    // Notify initial state
    onUpdate?.(this.snapshot(execution));

    // 6. Execute nodes in topological order
    const outputs = new Map<string, Map<string, ProviderOutput>>();

    for (const nodeId of executionOrder) {
      if (this.abortController.signal.aborted) {
        this.markRemainingCancelled(execution, nodeId);
        execution.status = 'cancelled';
        break;
      }

      const nodeExec = execution.nodeExecutions.find((n) => n.nodeId === nodeId)!;
      const node = graph.nodes.find((n) => n.id === nodeId)!;

      // Resolve inputs from upstream outputs
      const resolvedInputs = this.resolveInputs(nodeId, edgeMap, outputs);

      // Check for missing upstream outputs (upstream failed or was skipped)
      const requiredEdges = edgeMap.get(nodeId) ?? [];
      const missingUpstream = requiredEdges.filter(
        (edge) => !outputs.has(edge.source),
      );
      if (missingUpstream.length > 0) {
        nodeExec.status = 'skipped';
        nodeExec.completedAt = new Date().toISOString();
        this.addLog(
          nodeExec,
          'warn',
          `Skipped: missing input from ${missingUpstream.map((e) => e.source).join(', ')}`,
        );
        this.updateProgress(execution);
        onUpdate?.(this.snapshot(execution));
        continue;
      }

      // Execute with retry
      let success = false;
      for (let attempt = 0; attempt <= this.config.maxRetries; attempt++) {
        if (this.abortController.signal.aborted) break;

        nodeExec.status = 'running';
        nodeExec.startedAt = new Date().toISOString();
        nodeExec.attempts = attempt + 1;
        nodeExec.inputs = resolvedInputs;
        this.addLog(nodeExec, 'info', `Starting execution (attempt ${attempt + 1})`);
        this.updateProgress(execution);
        onUpdate?.(this.snapshot(execution));

        try {
          const result = await this.provider.execute(
            {
              nodeType: node.type,
              params: node.data,
              inputs: resolvedInputs,
            },
            (progress, message) => {
              nodeExec.progress = progress;
              nodeExec.progressMessage = message;
              this.updateProgress(execution);
              onUpdate?.(this.snapshot(execution));
            },
            this.abortController.signal,
          );

          // Success
          nodeExec.status = 'completed';
          nodeExec.progress = 100;
          nodeExec.completedAt = new Date().toISOString();
          nodeExec.outputs = { default: result };
          nodeExec.error = null;
          this.addLog(nodeExec, 'info', 'Completed successfully');

          // Store output for downstream nodes
          const nodeOutputs = new Map<string, ProviderOutput>();
          nodeOutputs.set('default', result);
          outputs.set(nodeId, nodeOutputs);

          success = true;
          break;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            nodeExec.status = 'cancelled';
            this.addLog(nodeExec, 'info', 'Cancelled');
            break;
          }

          const errorMsg = err instanceof Error ? err.message : String(err);
          nodeExec.error = errorMsg;
          this.addLog(nodeExec, 'error', `Failed: ${errorMsg}`);

          if (attempt < this.config.maxRetries) {
            this.addLog(nodeExec, 'info', `Retrying in ${this.config.retryDelayMs}ms...`);
            nodeExec.status = 'queued';
            onUpdate?.(this.snapshot(execution));
            await this.delay(this.config.retryDelayMs);
          }
        }
      }

      if (!success && nodeExec.status !== 'cancelled') {
        nodeExec.status = 'failed';
        nodeExec.completedAt = new Date().toISOString();
        // Don't break — let independent branches continue.
        // Nodes that depend on this one will be caught by the upstream check.
        this.addLog(nodeExec, 'error', `Failed after ${nodeExec.attempts} attempt(s)`);
        this.updateProgress(execution);
        onUpdate?.(this.snapshot(execution));
        continue;
      }

      this.updateProgress(execution);
      onUpdate?.(this.snapshot(execution));
    }

    // 7. Finalize — determine overall status from node results
    if (execution.status === 'running') {
      const hasFailed = execution.nodeExecutions.some((n) => n.status === 'failed');
      const hasCancelled = execution.nodeExecutions.some((n) => n.status === 'cancelled');

      if (hasCancelled) {
        execution.status = 'cancelled';
      } else if (hasFailed) {
        execution.status = 'failed';
        const failedNodes = execution.nodeExecutions
          .filter((n) => n.status === 'failed')
          .map((n) => n.nodeLabel);
        execution.error = `Failed node(s): ${failedNodes.join(', ')}`;
      } else {
        execution.status = 'completed';
        execution.progress = 100;
      }
    }
    execution.completedAt = new Date().toISOString();
    this.abortController = null;

    onUpdate?.(this.snapshot(execution));
    return this.snapshot(execution);
  }

  /** Cancel a running execution. */
  cancel(): void {
    this.abortController?.abort();
  }

  // ---- Private helpers ----

  private createNodeExecutions(
    graph: WorkflowGraph,
    order: string[],
  ): NodeExecution[] {
    return order.map((nodeId) => {
      const node = graph.nodes.find((n) => n.id === nodeId)!;
      return {
        id: crypto.randomUUID(),
        nodeId,
        nodeType: node.type,
        nodeLabel: node.label,
        status: 'pending',
        progress: 0,
        startedAt: null,
        completedAt: null,
        logs: [],
        inputs: {},
        outputs: {},
        error: null,
        attempts: 0,
      };
    });
  }

  private buildEdgeMap(
    graph: WorkflowGraph,
  ): Map<string, { source: string; sourceHandle: string; targetHandle: string }[]> {
    const map = new Map<
      string,
      { source: string; sourceHandle: string; targetHandle: string }[]
    >();
    for (const edge of graph.edges) {
      if (!map.has(edge.target)) map.set(edge.target, []);
      map.get(edge.target)!.push({
        source: edge.source,
        sourceHandle: edge.sourceHandle,
        targetHandle: edge.targetHandle,
      });
    }
    return map;
  }

  private resolveInputs(
    nodeId: string,
    edgeMap: Map<string, { source: string; sourceHandle: string; targetHandle: string }[]>,
    outputs: Map<string, Map<string, ProviderOutput>>,
  ): Record<string, ProviderOutput> {
    const inputs: Record<string, ProviderOutput> = {};
    const edges = edgeMap.get(nodeId) ?? [];
    for (const edge of edges) {
      const sourceOutputs = outputs.get(edge.source);
      if (sourceOutputs) {
        // Map sourceHandle to the output, fall back to 'default'
        const output = sourceOutputs.get(edge.sourceHandle) ?? sourceOutputs.get('default');
        if (output) {
          inputs[edge.targetHandle] = output;
        }
      }
    }
    return inputs;
  }

  private updateProgress(execution: Execution): void {
    const total = execution.nodeExecutions.length;
    if (total === 0) {
      execution.progress = 0;
      return;
    }
    const sum = execution.nodeExecutions.reduce(
      (acc, n) => acc + (n.status === 'completed' ? 100 : n.progress),
      0,
    );
    execution.progress = Math.round(sum / total);
  }

  private markRemainingCancelled(execution: Execution, fromNodeId: string): void {
    const idx = execution.executionOrder.indexOf(fromNodeId);
    for (let i = idx; i < execution.executionOrder.length; i++) {
      const ne = execution.nodeExecutions.find(
        (n) => n.nodeId === execution.executionOrder[i],
      );
      if (ne && ne.status === 'pending') {
        ne.status = 'cancelled';
      }
    }
  }


  private addLog(nodeExec: NodeExecution, level: LogEntry['level'], message: string): void {
    nodeExec.logs.push({
      timestamp: new Date().toISOString(),
      level,
      message,
    });
  }

  private snapshot(execution: Execution): Execution {
    return JSON.parse(JSON.stringify(execution));
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

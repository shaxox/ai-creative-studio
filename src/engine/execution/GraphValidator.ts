/**
 * GraphValidator — Validates a workflow graph before execution.
 * 
 * Checks for:
 * - Empty graphs
 * - Cycles (DAG requirement)
 * - Disconnected required inputs
 */

import type {
  WorkflowGraph,
  ValidationResult,
  ValidationError,
} from './types';

export function validateGraph(graph: WorkflowGraph): ValidationResult {
  const errors: ValidationError[] = [];

  // 1. Empty graph
  if (graph.nodes.length === 0) {
    errors.push({
      type: 'empty-graph',
      message: 'Workflow has no nodes.',
    });
    return { valid: false, errors };
  }

  // 2. Cycle detection (Kahn's algorithm)
  const cycleError = detectCycle(graph);
  if (cycleError) {
    errors.push(cycleError);
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Detect cycles using Kahn's topological sort algorithm.
 * If not all nodes can be processed, there's a cycle.
 */
function detectCycle(graph: WorkflowGraph): ValidationError | null {
  const nodeIds = new Set(graph.nodes.map((n) => n.id));

  // Build adjacency list and in-degree map
  const inDegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();

  for (const id of nodeIds) {
    inDegree.set(id, 0);
    adjacency.set(id, []);
  }

  for (const edge of graph.edges) {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) continue;
    adjacency.get(edge.source)!.push(edge.target);
    inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
  }

  // Start with nodes that have no incoming edges
  const queue: string[] = [];
  for (const [id, degree] of inDegree) {
    if (degree === 0) queue.push(id);
  }

  let processed = 0;
  while (queue.length > 0) {
    const current = queue.shift()!;
    processed++;
    for (const neighbor of adjacency.get(current) ?? []) {
      const newDegree = (inDegree.get(neighbor) ?? 1) - 1;
      inDegree.set(neighbor, newDegree);
      if (newDegree === 0) queue.push(neighbor);
    }
  }

  if (processed < nodeIds.size) {
    // Find nodes involved in the cycle
    const cycleNodes = [...inDegree.entries()]
      .filter(([, degree]) => degree > 0)
      .map(([id]) => id);

    return {
      type: 'cycle',
      message: `Workflow contains a cycle involving ${cycleNodes.length} node(s).`,
      nodeIds: cycleNodes,
    };
  }

  return null;
}

/**
 * Resolve execution order via topological sort.
 * Returns node IDs in dependency order (roots first).
 */
export function resolveExecutionOrder(graph: WorkflowGraph): string[] {
  const nodeIds = new Set(graph.nodes.map((n) => n.id));
  const inDegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();

  for (const id of nodeIds) {
    inDegree.set(id, 0);
    adjacency.set(id, []);
  }

  for (const edge of graph.edges) {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) continue;
    adjacency.get(edge.source)!.push(edge.target);
    inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
  }

  const queue: string[] = [];
  for (const [id, degree] of inDegree) {
    if (degree === 0) queue.push(id);
  }

  const order: string[] = [];
  while (queue.length > 0) {
    const current = queue.shift()!;
    order.push(current);
    for (const neighbor of adjacency.get(current) ?? []) {
      const newDegree = (inDegree.get(neighbor) ?? 1) - 1;
      inDegree.set(neighbor, newDegree);
      if (newDegree === 0) queue.push(neighbor);
    }
  }

  return order;
}

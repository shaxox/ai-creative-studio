import { describe, it, expect } from 'vitest';
import { validateGraph, resolveExecutionOrder } from '../engine/execution/GraphValidator';
import type { WorkflowGraph } from '../engine/execution/types';

describe('GraphValidator', () => {
  it('rejects an empty graph', () => {
    const graph: WorkflowGraph = { nodes: [], edges: [] };
    const result = validateGraph(graph);
    expect(result.valid).toBe(false);
    expect(result.errors[0].type).toBe('empty-graph');
  });

  it('accepts a valid linear graph', () => {
    const graph: WorkflowGraph = {
      nodes: [
        { id: 'a', type: 'text-input', label: 'Text', data: {} },
        { id: 'b', type: 'image-generator', label: 'Gen', data: {} },
        { id: 'c', type: 'upscaler', label: 'Up', data: {} },
      ],
      edges: [
        { id: 'e1', source: 'a', sourceHandle: 'text', target: 'b', targetHandle: 'prompt' },
        { id: 'e2', source: 'b', sourceHandle: 'image', target: 'c', targetHandle: 'image' },
      ],
    };
    const result = validateGraph(graph);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('detects a cycle', () => {
    const graph: WorkflowGraph = {
      nodes: [
        { id: 'a', type: 'a', label: 'A', data: {} },
        { id: 'b', type: 'b', label: 'B', data: {} },
        { id: 'c', type: 'c', label: 'C', data: {} },
      ],
      edges: [
        { id: 'e1', source: 'a', sourceHandle: 'out', target: 'b', targetHandle: 'in' },
        { id: 'e2', source: 'b', sourceHandle: 'out', target: 'c', targetHandle: 'in' },
        { id: 'e3', source: 'c', sourceHandle: 'out', target: 'a', targetHandle: 'in' },
      ],
    };
    const result = validateGraph(graph);
    expect(result.valid).toBe(false);
    expect(result.errors[0].type).toBe('cycle');
  });

  it('accepts a single node with no edges', () => {
    const graph: WorkflowGraph = {
      nodes: [{ id: 'a', type: 'text-input', label: 'Text', data: {} }],
      edges: [],
    };
    const result = validateGraph(graph);
    expect(result.valid).toBe(true);
  });
});

describe('resolveExecutionOrder', () => {
  it('returns nodes in dependency order', () => {
    const graph: WorkflowGraph = {
      nodes: [
        { id: 'c', type: 'c', label: 'C', data: {} },
        { id: 'a', type: 'a', label: 'A', data: {} },
        { id: 'b', type: 'b', label: 'B', data: {} },
      ],
      edges: [
        { id: 'e1', source: 'a', sourceHandle: 'out', target: 'b', targetHandle: 'in' },
        { id: 'e2', source: 'b', sourceHandle: 'out', target: 'c', targetHandle: 'in' },
      ],
    };
    const order = resolveExecutionOrder(graph);
    expect(order.indexOf('a')).toBeLessThan(order.indexOf('b'));
    expect(order.indexOf('b')).toBeLessThan(order.indexOf('c'));
  });

  it('handles parallel independent nodes', () => {
    const graph: WorkflowGraph = {
      nodes: [
        { id: 'a', type: 'a', label: 'A', data: {} },
        { id: 'b', type: 'b', label: 'B', data: {} },
        { id: 'c', type: 'c', label: 'C', data: {} },
      ],
      edges: [
        { id: 'e1', source: 'a', sourceHandle: 'out', target: 'c', targetHandle: 'in1' },
        { id: 'e2', source: 'b', sourceHandle: 'out', target: 'c', targetHandle: 'in2' },
      ],
    };
    const order = resolveExecutionOrder(graph);
    // a and b should both come before c
    expect(order.indexOf('a')).toBeLessThan(order.indexOf('c'));
    expect(order.indexOf('b')).toBeLessThan(order.indexOf('c'));
    expect(order).toHaveLength(3);
  });
});

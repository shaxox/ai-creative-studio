/**
 * Execution Types — Result model for workflow execution.
 * 
 * Execution state is SEPARATE from UI state.
 * These types represent the outcome of running a workflow graph.
 */

import type { ProviderOutput } from '../providers/types';

export type ExecutionStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type NodeExecutionStatus =
  | 'pending'
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'skipped';

export interface LogEntry {
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  message: string;
}

export interface NodeExecution {
  id: string;
  nodeId: string;
  nodeType: string;
  nodeLabel: string;
  status: NodeExecutionStatus;
  progress: number;                        // 0-100
  progressMessage?: string;
  startedAt: string | null;
  completedAt: string | null;
  logs: LogEntry[];
  inputs: Record<string, ProviderOutput>;  // resolved inputs from upstream
  outputs: Record<string, ProviderOutput>; // outputs produced
  error: string | null;
  attempts: number;
}

export interface Execution {
  id: string;
  workflowId: string;
  status: ExecutionStatus;
  startedAt: string;
  completedAt: string | null;
  nodeExecutions: NodeExecution[];
  executionOrder: string[];                // nodeIds in topological order

  /** Overall progress (0-100), computed from node executions. */
  progress: number;
  error: string | null;
}

// ============================================================
// Workflow Graph Types (for the execution engine)
// ============================================================

export interface WorkflowNode {
  id: string;
  type: string;
  label: string;
  data: Record<string, unknown>;
}

export interface WorkflowEdge {
  id: string;
  source: string;
  sourceHandle: string;
  target: string;
  targetHandle: string;
}

export interface WorkflowGraph {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

// ============================================================
// Validation
// ============================================================

export interface ValidationError {
  type: 'cycle' | 'disconnected' | 'missing-input' | 'invalid-connection' | 'empty-graph';
  message: string;
  nodeIds?: string[];
  edgeId?: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

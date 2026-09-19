/**
 * ExecutionRepository — Persistence for execution history.
 */

import type { DatabaseSync } from 'node:sqlite';

export interface ExecutionRow {
  id: string;
  workflowId: string;
  projectId: string;
  status: string;
  progress: number;
  startedAt: string;
  completedAt: string | null;
  error: string | null;
}

export interface NodeExecutionRow {
  id: string;
  executionId: string;
  nodeId: string;
  nodeType: string;
  nodeLabel: string;
  status: string;
  progress: number;
  progressMessage: string | null;
  attempts: number;
  startedAt: string | null;
  completedAt: string | null;
  inputs: string | null;   // JSON
  outputs: string | null;  // JSON
  logs: string | null;     // JSON
  error: string | null;
}

export interface ExecutionData {
  execution: ExecutionRow;
  nodeExecutions: NodeExecutionRow[];
}

export class ExecutionRepository {
  constructor(private db: DatabaseSync) {}

  /** Save an execution and its node executions. */
  saveExecution(data: ExecutionData): void {
    const { execution, nodeExecutions } = data;

    this.db.prepare(`
      INSERT INTO execution (id, workflowId, projectId, status, progress, startedAt, completedAt, error)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        status = excluded.status,
        progress = excluded.progress,
        completedAt = excluded.completedAt,
        error = excluded.error
    `).run(
      execution.id, execution.workflowId, execution.projectId,
      execution.status, execution.progress, execution.startedAt,
      execution.completedAt, execution.error,
    );

    // Clear and reinsert node executions
    this.db.prepare('DELETE FROM node_execution WHERE executionId = ?').run(execution.id);

    const insertNE = this.db.prepare(`
      INSERT INTO node_execution (id, executionId, nodeId, nodeType, nodeLabel, status, progress, progressMessage, attempts, startedAt, completedAt, inputs, outputs, logs, error)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const ne of nodeExecutions) {
      insertNE.run(
        ne.id, ne.executionId, ne.nodeId, ne.nodeType, ne.nodeLabel,
        ne.status, ne.progress, ne.progressMessage, ne.attempts,
        ne.startedAt, ne.completedAt, ne.inputs, ne.outputs,
        ne.logs, ne.error,
      );
    }
  }

  /** Load an execution by ID. */
  loadExecution(executionId: string): ExecutionData | null {
    const execution = this.db.prepare('SELECT * FROM execution WHERE id = ?').get(executionId) as unknown as ExecutionRow | undefined;
    if (!execution) return null;

    const nodeExecutions = this.db.prepare('SELECT * FROM node_execution WHERE executionId = ?').all(executionId) as unknown as NodeExecutionRow[];
    return { execution, nodeExecutions };
  }

  /** List executions for a project (newest first). */
  listExecutions(projectId: string): ExecutionRow[] {
    return this.db.prepare('SELECT * FROM execution WHERE projectId = ? ORDER BY startedAt DESC').all(projectId) as unknown as ExecutionRow[];
  }
}

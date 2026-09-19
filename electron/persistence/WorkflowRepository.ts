/**
 * WorkflowRepository — CRUD for workflows, nodes, and edges.
 */

import type { DatabaseSync } from 'node:sqlite';

export interface WorkflowRow {
  id: string;
  projectId: string;
  name: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowNodeRow {
  id: string;
  workflowId: string;
  type: string;
  label: string;
  positionX: number;
  positionY: number;
  data: string | null;  // JSON
  createdAt: string;
}

export interface WorkflowEdgeRow {
  id: string;
  workflowId: string;
  source: string;
  sourceHandle: string;
  target: string;
  targetHandle: string;
}

export interface WorkflowData {
  workflow: WorkflowRow;
  nodes: WorkflowNodeRow[];
  edges: WorkflowEdgeRow[];
}

export class WorkflowRepository {
  constructor(private db: DatabaseSync) {}

  /** Save a workflow (upsert workflow + clear/reinsert nodes + edges). */
  saveWorkflow(data: WorkflowData): void {
    const { workflow, nodes, edges } = data;

    this.db.prepare(`
      INSERT INTO workflow (id, projectId, name, version, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        version = excluded.version,
        updatedAt = excluded.updatedAt
    `).run(workflow.id, workflow.projectId, workflow.name, workflow.version, workflow.createdAt, workflow.updatedAt);

    // Clear and reinsert nodes + edges
    this.db.prepare('DELETE FROM workflow_edge WHERE workflowId = ?').run(workflow.id);
    this.db.prepare('DELETE FROM workflow_node WHERE workflowId = ?').run(workflow.id);

    const insertNode = this.db.prepare(`
      INSERT INTO workflow_node (id, workflowId, type, label, positionX, positionY, data, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const node of nodes) {
      insertNode.run(node.id, node.workflowId, node.type, node.label, node.positionX, node.positionY, node.data, node.createdAt);
    }

    const insertEdge = this.db.prepare(`
      INSERT INTO workflow_edge (id, workflowId, source, sourceHandle, target, targetHandle)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const edge of edges) {
      insertEdge.run(edge.id, edge.workflowId, edge.source, edge.sourceHandle, edge.target, edge.targetHandle);
    }
  }

  /** Load a workflow by ID. */
  loadWorkflow(workflowId: string): WorkflowData | null {
    const workflow = this.db.prepare('SELECT * FROM workflow WHERE id = ?').get(workflowId) as unknown as WorkflowRow | undefined;
    if (!workflow) return null;

    const nodes = this.db.prepare('SELECT * FROM workflow_node WHERE workflowId = ?').all(workflowId) as unknown as WorkflowNodeRow[];
    const edges = this.db.prepare('SELECT * FROM workflow_edge WHERE workflowId = ?').all(workflowId) as unknown as WorkflowEdgeRow[];

    return { workflow, nodes, edges };
  }

  /** List workflows for a project. */
  listWorkflows(projectId: string): WorkflowRow[] {
    return this.db.prepare('SELECT * FROM workflow WHERE projectId = ? ORDER BY createdAt').all(projectId) as unknown as WorkflowRow[];
  }

  /** Delete a workflow and its nodes/edges (CASCADE). */
  deleteWorkflow(workflowId: string): void {
    this.db.prepare('DELETE FROM workflow WHERE id = ?').run(workflowId);
  }
}

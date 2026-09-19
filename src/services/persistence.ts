/**
 * Persistence Service (Renderer Side)
 *
 * Wraps the preload IPC API with proper TypeScript types.
 * The renderer NEVER touches SQLite or the filesystem directly.
 */

import type { ProjectData } from '../../electron/persistence/ProjectRepository';
import type { WorkflowData } from '../../electron/persistence/WorkflowRepository';
import type { ExecutionData, ExecutionRow } from '../../electron/persistence/ExecutionRepository';

interface FlowmanAPI {
  getVersion: () => Promise<string>;
  projects: {
    create: (data: ProjectData) => Promise<{ success: boolean }>;
    load: (projectId: string) => Promise<ProjectData | null>;
    save: (data: ProjectData) => Promise<{ success: boolean }>;
    delete: (projectId: string) => Promise<{ success: boolean }>;
    list: () => Promise<{ id: string; title: string; status: string; targetDuration: number; createdAt: string; updatedAt: string }[]>;
    rename: (projectId: string, newTitle: string) => Promise<{ success: boolean }>;
  };
  workflows: {
    save: (projectId: string, data: WorkflowData) => Promise<{ success: boolean }>;
    load: (projectId: string, workflowId: string) => Promise<WorkflowData | null>;
  };
  executions: {
    save: (projectId: string, data: ExecutionData) => Promise<{ success: boolean }>;
    list: (projectId: string) => Promise<ExecutionRow[]>;
    load: (projectId: string, executionId: string) => Promise<ExecutionData | null>;
  };
}

/** Get the preload API. Returns null if not in Electron. */
function getAPI(): FlowmanAPI | null {
  return (window as any).flowman as FlowmanAPI | null;
}

// ---- Project Operations ----

export async function createProjectOnDisk(data: ProjectData): Promise<boolean> {
  const api = getAPI();
  if (!api) return false;
  try {
    const result = await api.projects.create(data);
    return result.success;
  } catch (err) {
    console.error('[persistence] createProject failed:', err);
    return false;
  }
}

export async function loadProjectFromDisk(projectId: string): Promise<ProjectData | null> {
  const api = getAPI();
  if (!api) return null;
  try {
    return await api.projects.load(projectId);
  } catch (err) {
    console.error('[persistence] loadProject failed:', err);
    return null;
  }
}

export async function saveProjectToDisk(data: ProjectData): Promise<boolean> {
  const api = getAPI();
  if (!api) return false;
  try {
    const result = await api.projects.save(data);
    return result.success;
  } catch (err) {
    console.error('[persistence] saveProject failed:', err);
    return false;
  }
}

export async function deleteProjectFromDisk(projectId: string): Promise<boolean> {
  const api = getAPI();
  if (!api) return false;
  try {
    const result = await api.projects.delete(projectId);
    return result.success;
  } catch (err) {
    console.error('[persistence] deleteProject failed:', err);
    return false;
  }
}

export async function listProjectsFromDisk() {
  const api = getAPI();
  if (!api) return [];
  try {
    return await api.projects.list();
  } catch (err) {
    console.error('[persistence] listProjects failed:', err);
    return [];
  }
}

export async function renameProjectOnDisk(projectId: string, newTitle: string): Promise<boolean> {
  const api = getAPI();
  if (!api) return false;
  try {
    const result = await api.projects.rename(projectId, newTitle);
    return result.success;
  } catch (err) {
    console.error('[persistence] renameProject failed:', err);
    return false;
  }
}

// ---- Workflow Operations ----

export async function saveWorkflowToDisk(projectId: string, data: WorkflowData): Promise<boolean> {
  const api = getAPI();
  if (!api) return false;
  try {
    const result = await api.workflows.save(projectId, data);
    return result.success;
  } catch (err) {
    console.error('[persistence] saveWorkflow failed:', err);
    return false;
  }
}

export async function loadWorkflowFromDisk(projectId: string, workflowId: string): Promise<WorkflowData | null> {
  const api = getAPI();
  if (!api) return null;
  try {
    return await api.workflows.load(projectId, workflowId);
  } catch (err) {
    console.error('[persistence] loadWorkflow failed:', err);
    return null;
  }
}

// ---- Execution Operations ----

export async function saveExecutionToDisk(projectId: string, data: ExecutionData): Promise<boolean> {
  const api = getAPI();
  if (!api) return false;
  try {
    const result = await api.executions.save(projectId, data);
    return result.success;
  } catch (err) {
    console.error('[persistence] saveExecution failed:', err);
    return false;
  }
}

export async function listExecutionsFromDisk(projectId: string): Promise<ExecutionRow[]> {
  const api = getAPI();
  if (!api) return [];
  try {
    return await api.executions.list(projectId);
  } catch (err) {
    console.error('[persistence] listExecutions failed:', err);
    return [];
  }
}

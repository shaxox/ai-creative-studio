/**
 * PersistenceService — Coordinates database and filesystem operations.
 *
 * This is the top-level API that IPC handlers call.
 * Each project gets its own SQLite database file.
 */

import { Database } from './Database.js';
import { ProjectStorage } from './ProjectStorage.js';
import { ProjectRepository, type ProjectData } from './ProjectRepository.js';
import { WorkflowRepository, type WorkflowData } from './WorkflowRepository.js';
import { ExecutionRepository, type ExecutionData, type ExecutionRow } from './ExecutionRepository.js';

export interface ProjectListItem {
  id: string;
  title: string;
  status: string;
  targetDuration: number;
  createdAt: string;
  updatedAt: string;
}

export class PersistenceService {
  private storage: ProjectStorage;
  private openDatabases = new Map<string, Database>();

  constructor(projectsRoot?: string) {
    this.storage = new ProjectStorage(projectsRoot);
  }

  // ---- Project Lifecycle ----

  /** Create a new project on disk. Returns the db path. */
  createProject(data: ProjectData): void {
    const projectId = data.project.id;
    this.storage.createProjectDirs(projectId);

    const db = this.openDb(projectId);
    const repo = new ProjectRepository(db.connection);
    db.transaction(() => {
      repo.saveProject(data);
    });
  }

  /** Load a project's full data. */
  loadProject(projectId: string): ProjectData | null {
    const db = this.openDb(projectId);
    const repo = new ProjectRepository(db.connection);
    return repo.loadProject(projectId);
  }

  /** Save project state (full overwrite of children). */
  saveProject(data: ProjectData): void {
    const db = this.openDb(data.project.id);
    const repo = new ProjectRepository(db.connection);
    db.transaction(() => {
      repo.saveProject(data);
    });
  }

  /** Delete a project (database + filesystem). */
  deleteProject(projectId: string): void {
    this.closeDb(projectId);
    this.storage.deleteProjectDirs(projectId);
  }

  /** Rename a project. */
  renameProject(projectId: string, newTitle: string): void {
    const db = this.openDb(projectId);
    const repo = new ProjectRepository(db.connection);
    repo.renameProject(projectId, newTitle);
  }

  /** List all projects with summary info. */
  listProjects(): ProjectListItem[] {
    const projectIds = this.storage.listProjectIds();
    const items: ProjectListItem[] = [];

    for (const id of projectIds) {
      try {
        const db = this.openDb(id);
        const repo = new ProjectRepository(db.connection);
        const data = repo.loadProject(id);
        if (data) {
          items.push({
            id: data.project.id,
            title: data.project.title,
            status: data.project.status,
            targetDuration: data.project.targetDuration,
            createdAt: data.project.createdAt,
            updatedAt: data.project.updatedAt,
          });
        }
      } catch {
        // Skip corrupted projects — don't crash the list
        console.error(`[PersistenceService] Failed to read project ${id}`);
      }
    }

    return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  // ---- Workflow ----

  saveWorkflow(projectId: string, data: WorkflowData): void {
    const db = this.openDb(projectId);
    const repo = new WorkflowRepository(db.connection);
    db.transaction(() => {
      repo.saveWorkflow(data);
    });
  }

  loadWorkflow(projectId: string, workflowId: string): WorkflowData | null {
    const db = this.openDb(projectId);
    const repo = new WorkflowRepository(db.connection);
    return repo.loadWorkflow(workflowId);
  }

  // ---- Execution History ----

  saveExecution(projectId: string, data: ExecutionData): void {
    const db = this.openDb(projectId);
    const repo = new ExecutionRepository(db.connection);
    db.transaction(() => {
      repo.saveExecution(data);
    });
  }

  listExecutions(projectId: string): ExecutionRow[] {
    const db = this.openDb(projectId);
    const repo = new ExecutionRepository(db.connection);
    return repo.listExecutions(projectId);
  }

  loadExecution(projectId: string, executionId: string): ExecutionData | null {
    const db = this.openDb(projectId);
    const repo = new ExecutionRepository(db.connection);
    return repo.loadExecution(executionId);
  }

  // ---- Database Management ----

  /** Open (or reuse) a database for a project. */
  private openDb(projectId: string): Database {
    if (this.openDatabases.has(projectId)) {
      return this.openDatabases.get(projectId)!;
    }

    const dbPath = this.storage.getDbPath(projectId);
    const db = new Database(dbPath);
    this.openDatabases.set(projectId, db);
    return db;
  }

  /** Close a specific project database. */
  private closeDb(projectId: string): void {
    const db = this.openDatabases.get(projectId);
    if (db) {
      db.close();
      this.openDatabases.delete(projectId);
    }
  }

  /** Close all open databases (app shutdown). */
  closeAll(): void {
    for (const [_id, db] of this.openDatabases) {
      db.close();
    }
    this.openDatabases.clear();
  }
}

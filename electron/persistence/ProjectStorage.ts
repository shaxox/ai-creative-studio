/**
 * ProjectStorage — Filesystem operations for project directories.
 *
 * Creates and manages the project directory structure:
 *   <projectsRoot>/<projectId>/
 *     project.db
 *     assets/
 *       original/
 *       generated/
 *       derived/
 *       thumbnails/
 *     exports/
 *     cache/
 */

import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';

const ASSET_SUBDIRS = ['original', 'generated', 'derived', 'thumbnails'] as const;
const PROJECT_SUBDIRS = ['assets', 'exports', 'cache'] as const;

export class ProjectStorage {
  private projectsRoot: string;

  constructor(projectsRoot?: string) {
    this.projectsRoot = projectsRoot ?? path.join(app.getPath('userData'), 'projects');
    // Ensure root exists
    fs.mkdirSync(this.projectsRoot, { recursive: true });
  }

  /** Get the root directory for all projects. */
  getProjectsRoot(): string {
    return this.projectsRoot;
  }

  /** Get the directory for a specific project. */
  getProjectDir(projectId: string): string {
    this.validateId(projectId);
    return path.join(this.projectsRoot, projectId);
  }

  /** Get the database path for a project. */
  getDbPath(projectId: string): string {
    return path.join(this.getProjectDir(projectId), 'project.db');
  }

  /** Get a specific asset subdirectory. */
  getAssetDir(projectId: string, category: typeof ASSET_SUBDIRS[number]): string {
    return path.join(this.getProjectDir(projectId), 'assets', category);
  }

  /** Get the exports directory. */
  getExportsDir(projectId: string): string {
    return path.join(this.getProjectDir(projectId), 'exports');
  }

  /** Create the full project directory structure. */
  createProjectDirs(projectId: string): void {
    this.validateId(projectId);
    const projectDir = this.getProjectDir(projectId);

    // Create project root
    fs.mkdirSync(projectDir, { recursive: true });

    // Create subdirectories
    for (const sub of PROJECT_SUBDIRS) {
      fs.mkdirSync(path.join(projectDir, sub), { recursive: true });
    }

    // Create asset subdirectories
    for (const assetSub of ASSET_SUBDIRS) {
      fs.mkdirSync(path.join(projectDir, 'assets', assetSub), { recursive: true });
    }
  }

  /** Delete a project's directory entirely. */
  deleteProjectDirs(projectId: string): void {
    this.validateId(projectId);
    const projectDir = this.getProjectDir(projectId);
    if (fs.existsSync(projectDir)) {
      fs.rmSync(projectDir, { recursive: true, force: true });
    }
  }

  /** Check if a project directory exists. */
  projectExists(projectId: string): boolean {
    this.validateId(projectId);
    return fs.existsSync(this.getProjectDir(projectId));
  }

  /** List all project IDs (directories in the projects root). */
  listProjectIds(): string[] {
    if (!fs.existsSync(this.projectsRoot)) return [];
    return fs.readdirSync(this.projectsRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .filter((entry) => fs.existsSync(path.join(this.projectsRoot, entry.name, 'project.db')))
      .map((entry) => entry.name);
  }

  /** Validate a project ID to prevent path traversal. */
  private validateId(id: string): void {
    if (!id || typeof id !== 'string') {
      throw new Error('Invalid project ID: must be a non-empty string');
    }
    // UUID format — only allow alphanumeric + hyphens
    if (!/^[a-zA-Z0-9-]+$/.test(id)) {
      throw new Error(`Invalid project ID: "${id}" contains unsafe characters`);
    }
    // Prevent path traversal
    const resolved = path.resolve(this.projectsRoot, id);
    if (!resolved.startsWith(this.projectsRoot)) {
      throw new Error(`Invalid project ID: path traversal detected`);
    }
  }
}

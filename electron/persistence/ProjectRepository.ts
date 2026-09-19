/**
 * ProjectRepository — CRUD operations for project metadata.
 *
 * Handles serialization between domain types and SQL rows.
 * Runs in Electron main process only.
 */

import type { DatabaseSync } from 'node:sqlite';

/** Serializable project row (what goes into/out of SQLite). */
export interface ProjectRow {
  id: string;
  title: string;
  prompt: string;
  targetDuration: number;
  status: string;
  visualStyle: string | null;
  voiceProfile: string | null;
  musicStyle: string | null;
  script: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface SceneRow {
  id: string;
  projectId: string;
  index_num: number;
  title: string;
  description: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShotRow {
  id: string;
  sceneId: string;
  index_num: number;
  description: string;
  duration: number;
  startTime: number;
  status: string;
  cameraAngle: string | null;
  transition: string;
  prompt: string;
  negativePrompt: string | null;
  seed: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface AssetRow {
  id: string;
  projectId: string;
  type: string;
  name: string;
  status: string;
  filePath: string | null;
  previewUrl: string | null;
  metadata: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  generatedAt: string | null;
  error: string | null;
}

export interface AssetRefRow {
  id: string;
  assetId: string;
  role: string;
  sceneId: string | null;
  shotId: string | null;
}

/** Full serializable project data for save/load. */
export interface ProjectData {
  project: ProjectRow;
  scenes: SceneRow[];
  shots: ShotRow[];
  assets: AssetRow[];
  assetRefs: AssetRefRow[];
}

export class ProjectRepository {
  constructor(private db: DatabaseSync) {}

  /** Save entire project (upsert project + scenes + shots + assets + refs). */
  saveProject(data: ProjectData): void {
    const { project, scenes, shots, assets, assetRefs } = data;

    // Upsert project
    this.db.prepare(`
      INSERT INTO project (id, title, prompt, targetDuration, status, visualStyle, voiceProfile, musicStyle, script, version, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        prompt = excluded.prompt,
        targetDuration = excluded.targetDuration,
        status = excluded.status,
        visualStyle = excluded.visualStyle,
        voiceProfile = excluded.voiceProfile,
        musicStyle = excluded.musicStyle,
        script = excluded.script,
        version = excluded.version,
        updatedAt = excluded.updatedAt
    `).run(
      project.id, project.title, project.prompt, project.targetDuration,
      project.status, project.visualStyle, project.voiceProfile,
      project.musicStyle, project.script, project.version,
      project.createdAt, project.updatedAt,
    );

    // Clear and re-insert child entities (simpler than diffing)
    this.db.prepare('DELETE FROM asset_ref WHERE assetId IN (SELECT id FROM asset WHERE projectId = ?)').run(project.id);
    this.db.prepare('DELETE FROM asset WHERE projectId = ?').run(project.id);
    this.db.prepare('DELETE FROM shot WHERE sceneId IN (SELECT id FROM scene WHERE projectId = ?)').run(project.id);
    this.db.prepare('DELETE FROM scene WHERE projectId = ?').run(project.id);

    // Insert scenes
    const insertScene = this.db.prepare(`
      INSERT INTO scene (id, projectId, index_num, title, description, status, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const scene of scenes) {
      insertScene.run(scene.id, scene.projectId, scene.index_num, scene.title, scene.description, scene.status, scene.createdAt, scene.updatedAt);
    }

    // Insert shots
    const insertShot = this.db.prepare(`
      INSERT INTO shot (id, sceneId, index_num, description, duration, startTime, status, cameraAngle, transition, prompt, negativePrompt, seed, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const shot of shots) {
      insertShot.run(
        shot.id, shot.sceneId, shot.index_num, shot.description,
        shot.duration, shot.startTime, shot.status, shot.cameraAngle,
        shot.transition, shot.prompt, shot.negativePrompt, shot.seed,
        shot.createdAt, shot.updatedAt,
      );
    }

    // Insert assets
    const insertAsset = this.db.prepare(`
      INSERT INTO asset (id, projectId, type, name, status, filePath, previewUrl, metadata, version, createdAt, updatedAt, generatedAt, error)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const asset of assets) {
      insertAsset.run(
        asset.id, asset.projectId, asset.type, asset.name, asset.status,
        asset.filePath, asset.previewUrl, asset.metadata, asset.version,
        asset.createdAt, asset.updatedAt, asset.generatedAt, asset.error,
      );
    }

    // Insert asset references
    const insertRef = this.db.prepare(`
      INSERT INTO asset_ref (id, assetId, role, sceneId, shotId)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const ref of assetRefs) {
      insertRef.run(ref.id, ref.assetId, ref.role, ref.sceneId, ref.shotId);
    }
  }

  /** Load full project data. Returns null if not found. */
  loadProject(projectId: string): ProjectData | null {
    const project = this.db.prepare('SELECT * FROM project WHERE id = ?').get(projectId) as unknown as ProjectRow | undefined;
    if (!project) return null;

    const scenes = this.db.prepare('SELECT * FROM scene WHERE projectId = ? ORDER BY index_num').all(projectId) as unknown as SceneRow[];
    const sceneIds = scenes.map((s) => s.id);

    let shots: ShotRow[] = [];
    if (sceneIds.length > 0) {
      const placeholders = sceneIds.map(() => '?').join(',');
      shots = this.db.prepare(`SELECT * FROM shot WHERE sceneId IN (${placeholders}) ORDER BY index_num`).all(...sceneIds) as unknown as ShotRow[];
    }

    const assets = this.db.prepare('SELECT * FROM asset WHERE projectId = ?').all(projectId) as unknown as AssetRow[];

    let assetRefs: AssetRefRow[] = [];
    const assetIds = assets.map((a) => a.id);
    if (assetIds.length > 0) {
      const placeholders = assetIds.map(() => '?').join(',');
      assetRefs = this.db.prepare(`SELECT * FROM asset_ref WHERE assetId IN (${placeholders})`).all(...assetIds) as unknown as AssetRefRow[];
    }

    return { project, scenes, shots, assets, assetRefs };
  }

  /** Update project title. */
  renameProject(projectId: string, newTitle: string): void {
    this.db.prepare('UPDATE project SET title = ?, updatedAt = ? WHERE id = ?')
      .run(newTitle, new Date().toISOString(), projectId);
  }

  /** Delete a project and all child entities (CASCADE). */
  deleteProject(projectId: string): void {
    this.db.prepare('DELETE FROM project WHERE id = ?').run(projectId);
  }

  /** Check if a project exists. */
  projectExists(projectId: string): boolean {
    const row = this.db.prepare('SELECT id FROM project WHERE id = ?').get(projectId);
    return row !== undefined;
  }
}

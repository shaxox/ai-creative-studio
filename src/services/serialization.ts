/**
 * Serialization — Convert between domain types (Zustand) and persistence rows (SQLite).
 *
 * This module is the boundary between the application's in-memory model
 * and the persistence layer. JSON fields are serialized/deserialized here.
 */

import type { Project, Scene, Shot, Asset, AssetReference } from '../engine/types';
import type { ProjectData, SceneRow, ShotRow, AssetRow, AssetRefRow } from '../../electron/persistence/ProjectRepository';

/** Serialize a Zustand Project into ProjectData for persistence. */
export function serializeProjectForDisk(project: Project): ProjectData {
  const now = new Date().toISOString();

  const scenes: SceneRow[] = project.scenes.map((scene) => ({
    id: scene.id,
    projectId: project.id,
    index_num: scene.index,
    title: scene.title,
    description: scene.description,
    status: scene.status,
    createdAt: now,
    updatedAt: now,
  }));

  const shots: ShotRow[] = project.scenes.flatMap((scene) =>
    scene.shots.map((shot) => ({
      id: shot.id,
      sceneId: shot.sceneId,
      index_num: shot.index,
      description: shot.description,
      duration: shot.duration,
      startTime: shot.startTime,
      status: shot.status,
      cameraAngle: shot.cameraAngle ?? null,
      transition: shot.transition,
      prompt: shot.prompt,
      negativePrompt: shot.negativePrompt ?? null,
      seed: shot.seed ?? null,
      createdAt: now,
      updatedAt: now,
    })),
  );

  const assets: AssetRow[] = project.assets.map((asset) => ({
    id: asset.id,
    projectId: asset.projectId,
    type: asset.type,
    name: asset.name,
    status: asset.status,
    filePath: asset.filePath,
    previewUrl: asset.previewUrl,
    metadata: JSON.stringify(asset.metadata),
    version: asset.version,
    createdAt: asset.createdAt,
    updatedAt: now,
    generatedAt: asset.generatedAt,
    error: asset.error,
  }));

  // Collect all asset refs from all shots
  const assetRefs: AssetRefRow[] = project.scenes.flatMap((scene) =>
    scene.shots.flatMap((shot) =>
      shot.assetRefs.map((ref) => ({
        id: crypto.randomUUID(),
        assetId: ref.assetId,
        role: ref.role,
        sceneId: ref.sceneId ?? null,
        shotId: ref.shotId ?? null,
      })),
    ),
  );

  return {
    project: {
      id: project.id,
      title: project.title,
      prompt: project.prompt,
      targetDuration: project.targetDuration,
      status: project.status,
      visualStyle: project.visualStyle ? JSON.stringify(project.visualStyle) : null,
      voiceProfile: project.voiceProfile ? JSON.stringify(project.voiceProfile) : null,
      musicStyle: project.musicStyle ? JSON.stringify(project.musicStyle) : null,
      script: project.script ? JSON.stringify(project.script) : null,
      version: project.version,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    },
    scenes,
    shots,
    assets,
    assetRefs,
  };
}

/** Deserialize ProjectData from SQLite back into a domain Project. */
export function deserializeProjectFromDisk(data: ProjectData): Project {
  const { project: row, scenes: sceneRows, shots: shotRows, assets: assetRows, assetRefs: refRows } = data;

  // Group shots by scene
  const shotsByScene = new Map<string, Shot[]>();
  for (const shotRow of shotRows) {
    const shot: Shot = {
      id: shotRow.id,
      sceneId: shotRow.sceneId,
      index: shotRow.index_num,
      description: shotRow.description,
      duration: shotRow.duration,
      startTime: shotRow.startTime,
      status: shotRow.status as Shot['status'],
      cameraAngle: shotRow.cameraAngle ?? undefined,
      transition: shotRow.transition as Shot['transition'],
      prompt: shotRow.prompt,
      negativePrompt: shotRow.negativePrompt ?? undefined,
      seed: shotRow.seed ?? undefined,
      assetRefs: refRows
        .filter((r) => r.shotId === shotRow.id)
        .map((r) => ({
          assetId: r.assetId,
          role: r.role as AssetReference['role'],
          sceneId: r.sceneId ?? undefined,
          shotId: r.shotId ?? undefined,
        })),
    };
    if (!shotsByScene.has(shotRow.sceneId)) shotsByScene.set(shotRow.sceneId, []);
    shotsByScene.get(shotRow.sceneId)!.push(shot);
  }

  // Build scenes
  const scenes: Scene[] = sceneRows.map((sr) => ({
    id: sr.id,
    projectId: sr.projectId,
    index: sr.index_num,
    title: sr.title,
    description: sr.description,
    status: sr.status as Scene['status'],
    shots: shotsByScene.get(sr.id) ?? [],
  }));

  // Build assets
  const assets: Asset[] = assetRows.map((ar) => ({
    id: ar.id,
    projectId: ar.projectId,
    type: ar.type as Asset['type'],
    name: ar.name,
    status: ar.status as Asset['status'],
    filePath: ar.filePath,
    previewUrl: ar.previewUrl,
    metadata: ar.metadata ? JSON.parse(ar.metadata) : {},
    version: ar.version,
    createdAt: ar.createdAt,
    generatedAt: ar.generatedAt,
    error: ar.error,
  }));

  return {
    id: row.id,
    title: row.title,
    prompt: row.prompt,
    targetDuration: row.targetDuration,
    status: row.status as Project['status'],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    version: row.version,
    script: row.script ? JSON.parse(row.script) : null,
    scenes,
    assets,
    visualStyle: row.visualStyle ? JSON.parse(row.visualStyle) : null,
    voiceProfile: row.voiceProfile ? JSON.parse(row.voiceProfile) : null,
    musicStyle: row.musicStyle ? JSON.parse(row.musicStyle) : null,
  };
}

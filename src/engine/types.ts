/**
 * Flowman Production Engine — Core Type Definitions
 * 
 * Duration-independent data model for the AI creative production pipeline.
 * These types support projects from 40-second ads to 20-minute long-form video.
 * 
 * Hierarchy: Project → Scene[] → Shot[] → Asset[] → TimelineItem[]
 */

// ============================================================
// Utility Types
// ============================================================

/** ISO 8601 timestamp string */
export type Timestamp = string;

/** UUID string */
export type ID = string;

// ============================================================
// Project
// ============================================================

export type ProjectStatus =
  | 'draft'
  | 'scripting'
  | 'storyboarding'
  | 'planning'
  | 'generating'
  | 'compositing'
  | 'reviewing'
  | 'complete';

export interface VisualStyle {
  description: string;
  colorPalette?: string[];
  referenceImages?: string[];
}

export interface VoiceProfile {
  description: string;
  gender?: 'male' | 'female' | 'neutral';
  tone?: string;
  language?: string;
}

export interface MusicStyle {
  description: string;
  genre?: string;
  tempo?: 'slow' | 'medium' | 'fast';
  mood?: string;
}

export interface Script {
  fullText: string;
  scenes: SceneScript[];
  generatedAt: Timestamp;
  version: number;
}

export interface SceneScript {
  sceneIndex: number;
  title: string;
  description: string;
  dialogue: string;
  direction: string;
}

export interface Project {
  id: ID;
  title: string;
  prompt: string;
  targetDuration: number;          // seconds — not a limit, a target
  status: ProjectStatus;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  version: number;

  // Generated content
  script: Script | null;
  scenes: Scene[];

  // Project-level asset library (normalized — NOT nested inside shots)
  assets: Asset[];

  // Project-level creative direction
  visualStyle: VisualStyle | null;
  voiceProfile: VoiceProfile | null;
  musicStyle: MusicStyle | null;
}

// ============================================================
// Scene
// ============================================================

export type SceneStatus =
  | 'planned'
  | 'generating'
  | 'generated'
  | 'approved'
  | 'rejected';

export interface Scene {
  id: ID;
  projectId: ID;
  index: number;
  title: string;
  description: string;
  shots: Shot[];
  status: SceneStatus;
}

// We use a plain object + helper since interfaces can't have getters
export function getSceneDuration(scene: Scene): number {
  return scene.shots.reduce((sum, shot) => sum + shot.duration, 0);
}

// ============================================================
// Shot
// ============================================================

export type ShotStatus =
  | 'planned'
  | 'generating'
  | 'generated'
  | 'approved'
  | 'rejected'
  | 'regenerating';

export type TransitionType =
  | 'cut'
  | 'fade'
  | 'dissolve'
  | 'wipe'
  | 'none';

export interface Shot {
  id: ID;
  sceneId: ID;
  index: number;
  description: string;
  duration: number;                // seconds
  startTime: number;               // position in project timeline (seconds)
  status: ShotStatus;

  // References to project-level assets used in this shot
  assetRefs: AssetReference[];

  // Visual parameters
  cameraAngle?: string;
  transition: TransitionType;

  // AI generation metadata
  prompt: string;
  negativePrompt?: string;
  seed?: number;
}

// ============================================================
// Asset (Project-level — reusable across shots, scenes, timeline)
// ============================================================

export type AssetType =
  | 'image'
  | 'video'
  | 'voice'
  | 'music'
  | 'sfx'
  | 'motion-graphics'
  | 'subtitle';

export type AssetStatus =
  | 'pending'
  | 'queued'
  | 'generating'
  | 'complete'
  | 'failed'
  | 'cancelled';

export interface Asset {
  id: ID;
  projectId: ID;                   // belongs to the PROJECT, not a shot
  type: AssetType;
  name: string;                    // human-readable label
  status: AssetStatus;
  filePath: string | null;
  previewUrl: string | null;
  metadata: Record<string, unknown>;
  version: number;
  createdAt: Timestamp;
  generatedAt: Timestamp | null;
  error: string | null;
}

// ============================================================
// Asset Reference (how shots/timeline items link to assets)
// ============================================================

/**
 * Describes the role an asset plays within a shot or timeline.
 * This is what makes asset REUSE possible — the same asset can
 * appear in multiple shots with different roles.
 */
export type AssetRole =
  | 'primary-visual'               // main image/video for the shot
  | 'background'
  | 'overlay'
  | 'logo'
  | 'character'
  | 'voiceover'
  | 'background-music'
  | 'sound-effect'
  | 'subtitle'
  | 'reference';                   // creative reference, not rendered

export interface AssetReference {
  assetId: ID;                     // points to Asset.id in project.assets[]
  role: AssetRole;
  sceneId?: ID;                    // optional context
  shotId?: ID;                     // optional context
}

// ============================================================
// Timeline
// ============================================================

export type TrackType =
  | 'video'
  | 'overlay'
  | 'voice'
  | 'music'
  | 'sfx'
  | 'subtitle';

export interface TransitionEffect {
  type: TransitionType;
  duration: number;                // seconds
}

export interface TimelineItem {
  id: ID;
  assetId: ID;
  track: TrackType;
  startTime: number;               // seconds
  duration: number;                 // seconds
  layer: number;                    // z-order within track
  volume?: number;                  // 0-1, for audio tracks
  opacity?: number;                 // 0-1, for visual tracks
  transition?: TransitionEffect;
}

export interface Timeline {
  id: ID;
  projectId: ID;
  items: TimelineItem[];
  totalDuration: number;           // computed
}

// ============================================================
// Job System
// ============================================================

export type JobType =
  | 'script-generation'
  | 'storyboard-generation'
  | 'shot-planning'
  | 'image-generation'
  | 'video-generation'
  | 'voice-generation'
  | 'music-generation'
  | 'sfx-generation'
  | 'timeline-assembly'
  | 'compositing'
  | 'final-render';

export type JobStatus =
  | 'pending'
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'retrying';

export interface Job {
  id: ID;
  projectId: ID;
  type: JobType;
  targetId: ID;                    // shotId, sceneId, assetId, or projectId
  status: JobStatus;
  progress: number;                // 0-100
  attempts: number;
  maxRetries: number;
  error: string | null;
  createdAt: Timestamp;
  startedAt: Timestamp | null;
  completedAt: Timestamp | null;
}

// ============================================================
// Pipeline Stage
// ============================================================

export type PipelineStage =
  | 'script'
  | 'storyboard'
  | 'shot-planning'
  | 'asset-generation'
  | 'timeline-assembly'
  | 'compositing'
  | 'quality-control'
  | 'final-render';

export interface PipelineState {
  currentStage: PipelineStage | null;
  completedStages: PipelineStage[];
  isRunning: boolean;
  isPaused: boolean;
}

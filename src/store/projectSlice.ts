import type {
  Project,
  ProjectStatus,
  Scene,
  Shot,
  Asset,
  AssetStatus,
  AssetReference,
  ShotStatus,
} from '../engine/types';

export interface ProjectSlice {
  // State
  project: Project | null;

  // Actions
  setProject: (project: Project) => void;
  clearProject: () => void;
  updateProjectStatus: (status: ProjectStatus) => void;

  // Scene actions
  setScenes: (scenes: Scene[]) => void;
  updateScene: (sceneId: string, updates: Partial<Scene>) => void;

  // Shot actions
  updateShot: (shotId: string, updates: Partial<Shot>) => void;
  updateShotStatus: (shotId: string, status: ShotStatus) => void;
  addAssetRefToShot: (shotId: string, ref: AssetReference) => void;

  // Asset actions (project-level)
  addAsset: (asset: Asset) => void;
  updateAsset: (assetId: string, updates: Partial<Asset>) => void;
  updateAssetStatus: (assetId: string, status: AssetStatus, error?: string) => void;
  updateAssetPreview: (assetId: string, previewUrl: string, filePath?: string) => void;
  removeAsset: (assetId: string) => void;

  // Asset queries
  getAssetById: (assetId: string) => Asset | undefined;
  getAssetsForShot: (shotId: string) => Asset[];
}

export const createProjectSlice = (
  set: any,
  get?: any,
): ProjectSlice => ({
  project: null,

  setProject: (project) => set({ project }),

  clearProject: () => set({ project: null }),

  updateProjectStatus: (status) =>
    set((state: { project: Project | null }) => ({
      project: state.project
        ? { ...state.project, status, updatedAt: new Date().toISOString() }
        : null,
    })),

  setScenes: (scenes) =>
    set((state: { project: Project | null }) => ({
      project: state.project
        ? { ...state.project, scenes, updatedAt: new Date().toISOString() }
        : null,
    })),

  updateScene: (sceneId, updates) =>
    set((state: { project: Project | null }) => {
      if (!state.project) return {};
      return {
        project: {
          ...state.project,
          scenes: state.project.scenes.map((scene) =>
            scene.id === sceneId ? { ...scene, ...updates } : scene,
          ),
          updatedAt: new Date().toISOString(),
        },
      };
    }),

  updateShot: (shotId, updates) =>
    set((state: { project: Project | null }) => {
      if (!state.project) return {};
      return {
        project: {
          ...state.project,
          scenes: state.project.scenes.map((scene) => ({
            ...scene,
            shots: scene.shots.map((shot) =>
              shot.id === shotId ? { ...shot, ...updates } : shot,
            ),
          })),
          updatedAt: new Date().toISOString(),
        },
      };
    }),

  updateShotStatus: (shotId, status) =>
    set((state: { project: Project | null }) => {
      if (!state.project) return {};
      return {
        project: {
          ...state.project,
          scenes: state.project.scenes.map((scene) => ({
            ...scene,
            shots: scene.shots.map((shot) =>
              shot.id === shotId ? { ...shot, status } : shot,
            ),
          })),
          updatedAt: new Date().toISOString(),
        },
      };
    }),

  addAssetRefToShot: (shotId, ref) =>
    set((state: { project: Project | null }) => {
      if (!state.project) return {};
      return {
        project: {
          ...state.project,
          scenes: state.project.scenes.map((scene) => ({
            ...scene,
            shots: scene.shots.map((shot) =>
              shot.id === shotId
                ? { ...shot, assetRefs: [...shot.assetRefs, ref] }
                : shot,
            ),
          })),
          updatedAt: new Date().toISOString(),
        },
      };
    }),

  // ---- Project-level asset CRUD (flat array, no nesting) ----

  addAsset: (asset) =>
    set((state: { project: Project | null }) => {
      if (!state.project) return {};
      return {
        project: {
          ...state.project,
          assets: [...state.project.assets, asset],
          updatedAt: new Date().toISOString(),
        },
      };
    }),

  updateAsset: (assetId, updates) =>
    set((state: { project: Project | null }) => {
      if (!state.project) return {};
      return {
        project: {
          ...state.project,
          assets: state.project.assets.map((a) =>
            a.id === assetId ? { ...a, ...updates } : a,
          ),
          updatedAt: new Date().toISOString(),
        },
      };
    }),

  updateAssetStatus: (assetId, status, error) =>
    set((state: { project: Project | null }) => {
      if (!state.project) return {};
      return {
        project: {
          ...state.project,
          assets: state.project.assets.map((a) =>
            a.id === assetId
              ? { ...a, status, error: error ?? a.error }
              : a,
          ),
          updatedAt: new Date().toISOString(),
        },
      };
    }),

  updateAssetPreview: (assetId, previewUrl, filePath) =>
    set((state: { project: Project | null }) => {
      if (!state.project) return {};
      return {
        project: {
          ...state.project,
          assets: state.project.assets.map((a) =>
            a.id === assetId
              ? {
                  ...a,
                  previewUrl,
                  filePath: filePath ?? a.filePath,
                  status: 'complete' as const,
                  generatedAt: new Date().toISOString(),
                }
              : a,
          ),
          updatedAt: new Date().toISOString(),
        },
      };
    }),

  removeAsset: (assetId) =>
    set((state: { project: Project | null }) => {
      if (!state.project) return {};
      return {
        project: {
          ...state.project,
          assets: state.project.assets.filter((a) => a.id !== assetId),
          updatedAt: new Date().toISOString(),
        },
      };
    }),

  // ---- Queries (read from current state) ----

  getAssetById: (assetId) => {
    const project = (get?.() as { project: Project | null })?.project;
    return project?.assets.find((a) => a.id === assetId);
  },

  getAssetsForShot: (shotId) => {
    const project = (get?.() as { project: Project | null })?.project;
    if (!project) return [];
    // Find all asset refs for this shot, resolve to actual assets
    const refs = project.scenes
      .flatMap((s) => s.shots)
      .find((shot) => shot.id === shotId)
      ?.assetRefs ?? [];
    return refs
      .map((ref) => project.assets.find((a) => a.id === ref.assetId))
      .filter((a): a is Asset => a !== undefined);
  },
});

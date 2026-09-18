import type {
  Project,
  ProjectStatus,
  Scene,
  Shot,
  Asset,
  AssetStatus,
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

  // Asset actions
  addAsset: (shotId: string, asset: Asset) => void;
  updateAssetStatus: (assetId: string, status: AssetStatus, error?: string) => void;
  updateAssetPreview: (assetId: string, previewUrl: string, filePath?: string) => void;
}

export const createProjectSlice = (
  set: any,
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

  addAsset: (shotId, asset) =>
    set((state: { project: Project | null }) => {
      if (!state.project) return {};
      return {
        project: {
          ...state.project,
          scenes: state.project.scenes.map((scene) => ({
            ...scene,
            shots: scene.shots.map((shot) =>
              shot.id === shotId
                ? { ...shot, assets: [...shot.assets, asset] }
                : shot,
            ),
          })),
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
          scenes: state.project.scenes.map((scene) => ({
            ...scene,
            shots: scene.shots.map((shot) => ({
              ...shot,
              assets: shot.assets.map((asset) =>
                asset.id === assetId
                  ? { ...asset, status, error: error ?? asset.error }
                  : asset,
              ),
            })),
          })),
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
          scenes: state.project.scenes.map((scene) => ({
            ...scene,
            shots: scene.shots.map((shot) => ({
              ...shot,
              assets: shot.assets.map((asset) =>
                asset.id === assetId
                  ? {
                      ...asset,
                      previewUrl,
                      filePath: filePath ?? asset.filePath,
                      status: 'complete' as const,
                      generatedAt: new Date().toISOString(),
                    }
                  : asset,
              ),
            })),
          })),
          updatedAt: new Date().toISOString(),
        },
      };
    }),
});

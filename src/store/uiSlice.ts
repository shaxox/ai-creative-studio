import type { PipelineStage, PipelineState } from '../engine/types';

export interface UISlice {
  // Selection state
  selectedShotId: string | null;
  selectedAssetId: string | null;
  selectedSceneId: string | null;

  // Panel state
  inspectorTab: 'properties' | 'assets' | 'timeline';
  isNodeLibraryOpen: boolean;
  isTimelineVisible: boolean;

  // Pipeline state
  pipeline: PipelineState;

  // View
  currentView: 'canvas' | 'project' | 'timeline';

  // Actions
  setSelectedShot: (shotId: string | null) => void;
  setSelectedAsset: (assetId: string | null) => void;
  setSelectedScene: (sceneId: string | null) => void;
  setInspectorTab: (tab: 'properties' | 'assets' | 'timeline') => void;
  toggleNodeLibrary: () => void;
  toggleTimeline: () => void;
  setCurrentView: (view: 'canvas' | 'project' | 'timeline') => void;
  setPipelineStage: (stage: PipelineStage | null) => void;
  completePipelineStage: (stage: PipelineStage) => void;
  setPipelineRunning: (running: boolean) => void;
  resetPipeline: () => void;
}

const initialPipelineState: PipelineState = {
  currentStage: null,
  completedStages: [],
  isRunning: false,
  isPaused: false,
};

export const createUISlice = (set: any): UISlice => ({
  selectedShotId: null,
  selectedAssetId: null,
  selectedSceneId: null,
  inspectorTab: 'properties',
  isNodeLibraryOpen: true,
  isTimelineVisible: false,
  pipeline: { ...initialPipelineState },
  currentView: 'canvas',

  setSelectedShot: (shotId) => set({ selectedShotId: shotId }),
  setSelectedAsset: (assetId) => set({ selectedAssetId: assetId }),
  setSelectedScene: (sceneId) => set({ selectedSceneId: sceneId }),
  setInspectorTab: (tab) => set({ inspectorTab: tab }),
  toggleNodeLibrary: () =>
    set((state: UISlice) => ({ isNodeLibraryOpen: !state.isNodeLibraryOpen })),
  toggleTimeline: () =>
    set((state: UISlice) => ({ isTimelineVisible: !state.isTimelineVisible })),
  setCurrentView: (view) => set({ currentView: view }),

  setPipelineStage: (stage) =>
    set((state: UISlice) => ({
      pipeline: { ...state.pipeline, currentStage: stage },
    })),

  completePipelineStage: (stage) =>
    set((state: UISlice) => ({
      pipeline: {
        ...state.pipeline,
        completedStages: [...state.pipeline.completedStages, stage],
        currentStage: null,
      },
    })),

  setPipelineRunning: (running) =>
    set((state: UISlice) => ({
      pipeline: { ...state.pipeline, isRunning: running },
    })),

  resetPipeline: () =>
    set({ pipeline: { ...initialPipelineState } }),
});

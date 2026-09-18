/**
 * Flowman Global Store
 * 
 * Single Zustand store combining project, job, and UI state.
 * This is the single source of truth for the entire application.
 */

import { create } from 'zustand';
import { createProjectSlice, type ProjectSlice } from './projectSlice';
import { createJobSlice, type JobSlice } from './jobSlice';
import { createUISlice, type UISlice } from './uiSlice';

export type FlowmanStore = ProjectSlice & JobSlice & UISlice;

export const useFlowmanStore = create<FlowmanStore>()((...args) => ({
  ...createProjectSlice(args[0], args[1]),
  ...createJobSlice(args[0], args[1]),
  ...createUISlice(args[0]),
}));

// Convenience hooks for common selections
export const useProject = () => useFlowmanStore((s) => s.project);
export const useJobs = () => useFlowmanStore((s) => s.jobs);
export const usePipeline = () => useFlowmanStore((s) => s.pipeline);
export const useCurrentView = () => useFlowmanStore((s) => s.currentView);

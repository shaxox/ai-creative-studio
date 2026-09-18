/**
 * Flowman Global Store
 * 
 * Single Zustand store combining project, job, UI, and execution state.
 * This is the single source of truth for the entire application.
 */

import { create } from 'zustand';
import { createProjectSlice, type ProjectSlice } from './projectSlice';
import { createJobSlice, type JobSlice } from './jobSlice';
import { createUISlice, type UISlice } from './uiSlice';
import { createExecutionSlice, type ExecutionSlice } from './executionSlice';

export type FlowmanStore = ProjectSlice & JobSlice & UISlice & ExecutionSlice;

export const useFlowmanStore = create<FlowmanStore>()((...args) => ({
  ...createProjectSlice(args[0], args[1]),
  ...createJobSlice(args[0], args[1]),
  ...createUISlice(args[0]),
  ...createExecutionSlice(args[0]),
}));

// Convenience hooks for common selections
export const useProject = () => useFlowmanStore((s) => s.project);
export const useJobs = () => useFlowmanStore((s) => s.jobs);
export const usePipeline = () => useFlowmanStore((s) => s.pipeline);
export const useCurrentView = () => useFlowmanStore((s) => s.currentView);
export const useExecution = () => useFlowmanStore((s) => s.currentExecution);

import type { Execution } from '../engine/execution/types';

export interface ExecutionSlice {
  // State
  currentExecution: Execution | null;
  executionHistory: Execution[];

  // Actions
  setCurrentExecution: (execution: Execution | null) => void;
  updateCurrentExecution: (execution: Execution) => void;
  addToHistory: (execution: Execution) => void;
  clearHistory: () => void;
}

export const createExecutionSlice = (set: any): ExecutionSlice => ({
  currentExecution: null,
  executionHistory: [],

  setCurrentExecution: (execution) => set({ currentExecution: execution }),

  updateCurrentExecution: (execution) => set({ currentExecution: execution }),

  addToHistory: (execution) =>
    set((state: { executionHistory: Execution[] }) => ({
      executionHistory: [...state.executionHistory, execution],
    })),

  clearHistory: () => set({ executionHistory: [] }),
});

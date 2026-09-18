import type { DefaultEdgeOptions, FitViewOptions } from '@xyflow/react';

/**
 * Default viewport when no workflow is loaded.
 */
export const DEFAULT_VIEWPORT = { x: 0, y: 0, zoom: 1 };

/**
 * Zoom constraints.
 */
export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;

/**
 * Fit-view options used for keyboard shortcut (Ctrl+0).
 */
export const FIT_VIEW_OPTIONS: FitViewOptions = {
  padding: 0.2,
  duration: 300,
};

/**
 * Default edge styling applied to all new edges.
 */
export const DEFAULT_EDGE_OPTIONS: DefaultEdgeOptions = {
  type: 'smoothstep',
  animated: false,
  style: {
    stroke: 'rgba(255, 255, 255, 0.15)',
    strokeWidth: 1.5,
  },
};

/**
 * Grid / background configuration.
 */
export const GRID_SIZE = 20;
export const GRID_COLOR = 'rgba(255, 255, 255, 0.035)';

/**
 * Snap-to-grid step.
 */
export const SNAP_GRID: [number, number] = [GRID_SIZE, GRID_SIZE];

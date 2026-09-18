/**
 * ProjectManager — Factory for creating and managing projects.
 * 
 * Generates stable UUIDs and creates properly initialized Project objects
 * with all required fields. No hardcoded durations, scene counts, or shot counts.
 */

import type { Project, ID } from './types';

/** Generate a stable UUID v4. */
export function generateId(): ID {
  return crypto.randomUUID();
}

export interface CreateProjectOptions {
  prompt: string;
  targetDuration: number;        // seconds — user-specified, not fixed
  title?: string;
}

/**
 * Create a new Project with all fields properly initialized.
 * Scenes, shots, and assets start empty — populated by the pipeline.
 */
export function createProject(options: CreateProjectOptions): Project {
  const now = new Date().toISOString();

  return {
    id: generateId(),
    title: options.title || deriveTitle(options.prompt),
    prompt: options.prompt,
    targetDuration: options.targetDuration,
    status: 'draft',
    createdAt: now,
    updatedAt: now,
    version: 1,

    // Generated content — populated by pipeline stages
    script: null,
    scenes: [],
    assets: [],

    // Creative direction — populated by pipeline or user
    visualStyle: null,
    voiceProfile: null,
    musicStyle: null,
  };
}

/**
 * Derive a short title from a prompt.
 * Takes the first ~50 characters, trimmed at a word boundary.
 */
function deriveTitle(prompt: string): string {
  const cleaned = prompt.trim();
  if (cleaned.length <= 50) return cleaned;
  const truncated = cleaned.slice(0, 50);
  const lastSpace = truncated.lastIndexOf(' ');
  return (lastSpace > 20 ? truncated.slice(0, lastSpace) : truncated) + '…';
}

/** Common duration presets (seconds) — convenience, not constraints. */
export const DURATION_PRESETS = [
  { label: '15 seconds', value: 15 },
  { label: '30 seconds', value: 30 },
  { label: '40 seconds', value: 40 },
  { label: '1 minute', value: 60 },
  { label: '2 minutes', value: 120 },
  { label: '5 minutes', value: 300 },
  { label: '10 minutes', value: 600 },
  { label: '15 minutes', value: 900 },
  { label: '20 minutes', value: 1200 },
] as const;

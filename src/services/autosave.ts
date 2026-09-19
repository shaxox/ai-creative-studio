/**
 * Autosave Service — Debounced, coalesced project saving.
 *
 * Subscribes to Zustand store changes and saves to disk
 * after a configurable debounce period.
 *
 * Features:
 * - Debounce: does not save on every keystroke
 * - Coalesce: skips save if one is already in progress
 * - State tracking: Saved / Saving / Unsaved / Failed
 * - Safety: failed save does NOT destroy last known-good state
 */

import { saveProjectToDisk } from './persistence';
import { serializeProjectForDisk } from './serialization';
import { useFlowmanStore } from '../store';

export type SaveStatus = 'saved' | 'saving' | 'unsaved' | 'failed';

const AUTOSAVE_DEBOUNCE_MS = 2000;

let saveTimeout: ReturnType<typeof setTimeout> | null = null;
let isSaving = false;
let lastSaveStatus: SaveStatus = 'saved';
let statusListeners: ((status: SaveStatus) => void)[] = [];

/** Subscribe to save status changes. */
export function onSaveStatusChange(listener: (status: SaveStatus) => void): () => void {
  statusListeners.push(listener);
  return () => {
    statusListeners = statusListeners.filter((l) => l !== listener);
  };
}

function setSaveStatus(status: SaveStatus): void {
  lastSaveStatus = status;
  for (const listener of statusListeners) {
    listener(status);
  }
}

export function getSaveStatus(): SaveStatus {
  return lastSaveStatus;
}

/** Trigger a debounced save. */
export function scheduleSave(): void {
  if (saveTimeout) clearTimeout(saveTimeout);
  setSaveStatus('unsaved');

  saveTimeout = setTimeout(() => {
    performSave();
  }, AUTOSAVE_DEBOUNCE_MS);
}

/** Perform the actual save. */
async function performSave(): Promise<void> {
  if (isSaving) return; // coalesce — don't overlap

  const project = useFlowmanStore.getState().project;
  if (!project) return;

  isSaving = true;
  setSaveStatus('saving');

  try {
    const data = serializeProjectForDisk(project);
    const success = await saveProjectToDisk(data);

    if (success) {
      setSaveStatus('saved');
    } else {
      setSaveStatus('failed');
    }
  } catch (err) {
    console.error('[autosave] Save failed:', err);
    setSaveStatus('failed');
  } finally {
    isSaving = false;
  }
}

/** Force an immediate save (e.g., before app close). */
export async function forceSave(): Promise<void> {
  if (saveTimeout) {
    clearTimeout(saveTimeout);
    saveTimeout = null;
  }
  await performSave();
}

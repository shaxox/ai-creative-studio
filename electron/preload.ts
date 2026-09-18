import { contextBridge, ipcRenderer } from 'electron';

/**
 * Flowman Preload Script
 *
 * Exposes a controlled API surface from the main process to the renderer
 * via contextBridge. This is the ONLY way the renderer should communicate
 * with Node.js / Electron APIs.
 *
 * All methods exposed here must go through ipcRenderer.invoke() for
 * security (context isolation + sandbox enabled).
 */

const flowmanAPI = {
  /** Get the application version. */
  getVersion: (): Promise<string> => ipcRenderer.invoke('app:getVersion'),
};

contextBridge.exposeInMainWorld('flowman', flowmanAPI);

// Type declaration for the renderer to consume
export type FlowmanAPI = typeof flowmanAPI;

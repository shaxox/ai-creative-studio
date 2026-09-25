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

  // ---- Projects ----
  projects: {
    create: (data: unknown): Promise<{ success: boolean }> =>
      ipcRenderer.invoke('projects:create', data),
    load: (projectId: string): Promise<unknown> =>
      ipcRenderer.invoke('projects:load', projectId),
    save: (data: unknown): Promise<{ success: boolean }> =>
      ipcRenderer.invoke('projects:save', data),
    delete: (projectId: string): Promise<{ success: boolean }> =>
      ipcRenderer.invoke('projects:delete', projectId),
    list: (): Promise<unknown[]> =>
      ipcRenderer.invoke('projects:list'),
    rename: (projectId: string, newTitle: string): Promise<{ success: boolean }> =>
      ipcRenderer.invoke('projects:rename', projectId, newTitle),
  },

  // ---- Workflows ----
  workflows: {
    save: (projectId: string, data: unknown): Promise<{ success: boolean }> =>
      ipcRenderer.invoke('workflows:save', projectId, data),
    load: (projectId: string, workflowId: string): Promise<unknown> =>
      ipcRenderer.invoke('workflows:load', projectId, workflowId),
  },

  // ---- Executions ----
  executions: {
    save: (projectId: string, data: unknown): Promise<{ success: boolean }> =>
      ipcRenderer.invoke('executions:save', projectId, data),
    list: (projectId: string): Promise<unknown[]> =>
      ipcRenderer.invoke('executions:list', projectId),
    load: (projectId: string, executionId: string): Promise<unknown> =>
      ipcRenderer.invoke('executions:load', projectId, executionId),
  },

  // ---- Providers ----
  providers: {
    /** List all registered providers with their capabilities and health. */
    list: (): Promise<unknown[]> =>
      ipcRenderer.invoke('providers:list'),
    /** Check health for one or all providers. */
    health: (providerId?: string): Promise<unknown> =>
      ipcRenderer.invoke('providers:health', providerId),
    /** Query capabilities — optionally filter by a specific capability. */
    capabilities: (capability?: string): Promise<unknown[]> =>
      ipcRenderer.invoke('providers:capabilities', capability),
    /** Discover available models — optionally filter by capability. */
    models: (capability?: string): Promise<unknown[]> =>
      ipcRenderer.invoke('providers:models', capability),
    /** Validate a provider's configuration. */
    validateConfig: (providerId: string): Promise<{ valid: boolean; errors: string[] }> =>
      ipcRenderer.invoke('providers:validateConfig', providerId),
  },
};

contextBridge.exposeInMainWorld('flowman', flowmanAPI);

// Type declaration for the renderer to consume
export type FlowmanAPI = typeof flowmanAPI;

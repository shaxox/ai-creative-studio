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

  // ---- Gemini ----
  gemini: {
    /** Test Gemini API connection. */
    testConnection: (): Promise<{ status: string; message?: string }> =>
      ipcRenderer.invoke('gemini:testConnection'),
    /** Set Gemini API credential. The raw key is sent once and stored securely in main process. */
    setCredential: (apiKey: string): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke('gemini:setCredential', apiKey),
    /** Get Gemini configuration (without raw credential). */
    getConfig: (): Promise<unknown> =>
      ipcRenderer.invoke('gemini:getConfig'),
    /** Check credential status (configured/masked, never raw key). */
    getCredentialStatus: (): Promise<{ configured: boolean; masked: string }> =>
      ipcRenderer.invoke('gemini:getCredentialStatus'),
  },

  // ---- AI Runtime ----
  aiRuntime: {
    /** List all registered runtimes with status and capabilities. */
    listRuntimes: (): Promise<unknown[]> =>
      ipcRenderer.invoke('runtime:list'),
    /** Check health for one or all runtimes. */
    getRuntimeHealth: (runtimeId?: string): Promise<unknown> =>
      ipcRenderer.invoke('runtime:health', runtimeId),
    /** List all registered models across runtimes. */
    listModels: (): Promise<unknown[]> =>
      ipcRenderer.invoke('runtime:models'),
    /** Get current resource status (CPU, RAM, GPU, active jobs). */
    getResourceStatus: (): Promise<unknown> =>
      ipcRenderer.invoke('runtime:resources'),
  },
};

contextBridge.exposeInMainWorld('flowman', flowmanAPI);

// Type declaration for the renderer to consume
export type FlowmanAPI = typeof flowmanAPI;

import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PersistenceService } from './persistence/PersistenceService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Resolved paths for the renderer.
 * In development, Vite serves the frontend at VITE_DEV_SERVER_URL.
 * In production, the built files are loaded from disk.
 */
const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL'];
const RENDERER_DIST = path.join(__dirname, '../dist');
const PRELOAD_PATH = path.join(__dirname, 'preload.mjs');

let mainWindow: BrowserWindow | null = null;
let persistence: PersistenceService | null = null;

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    title: 'Flowman',
    backgroundColor: '#0d0d0f',
    show: false,
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Show window once the renderer is ready to avoid visual flash
  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  // Load content
  if (VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(RENDERER_DIST, 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ---- Initialize Persistence ----

function initPersistence(): void {
  persistence = new PersistenceService();
}

// ---- IPC Handlers ----

function registerIpcHandlers(): void {
  // App
  ipcMain.handle('app:getVersion', () => app.getVersion());

  // Projects
  ipcMain.handle('projects:create', (_event, data) => {
    persistence!.createProject(data);
    return { success: true };
  });

  ipcMain.handle('projects:load', (_event, projectId: string) => {
    return persistence!.loadProject(projectId);
  });

  ipcMain.handle('projects:save', (_event, data) => {
    persistence!.saveProject(data);
    return { success: true };
  });

  ipcMain.handle('projects:delete', (_event, projectId: string) => {
    persistence!.deleteProject(projectId);
    return { success: true };
  });

  ipcMain.handle('projects:list', () => {
    return persistence!.listProjects();
  });

  ipcMain.handle('projects:rename', (_event, projectId: string, newTitle: string) => {
    persistence!.renameProject(projectId, newTitle);
    return { success: true };
  });

  // Workflows
  ipcMain.handle('workflows:save', (_event, projectId: string, data) => {
    persistence!.saveWorkflow(projectId, data);
    return { success: true };
  });

  ipcMain.handle('workflows:load', (_event, projectId: string, workflowId: string) => {
    return persistence!.loadWorkflow(projectId, workflowId);
  });

  // Executions
  ipcMain.handle('executions:save', (_event, projectId: string, data) => {
    persistence!.saveExecution(projectId, data);
    return { success: true };
  });

  ipcMain.handle('executions:list', (_event, projectId: string) => {
    return persistence!.listExecutions(projectId);
  });

  ipcMain.handle('executions:load', (_event, projectId: string, executionId: string) => {
    return persistence!.loadExecution(projectId, executionId);
  });
}

// ---- Application Lifecycle ----

app.whenReady().then(() => {
  initPersistence();
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    // macOS: re-create window when dock icon is clicked and no windows are open
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  // On macOS, apps typically stay active until the user quits explicitly.
  // On Windows/Linux, quit when all windows are closed.
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', () => {
  // Close all databases on shutdown
  persistence?.closeAll();
});

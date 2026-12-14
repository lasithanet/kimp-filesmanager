import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type {
  AppSettings,
  AppUpdateStatus,
  CreateProjectRequest,
  ExtractZipRequest,
  KimpApi,
  OrganizeResult,
  RenameFileItemRequest,
  SaveCanvaLinksRequest,
  ScanProgressPayload,
  UploadFilesRequest,
} from '../src/shared/types';

const api: KimpApi = {
  selectRootFolder: () => ipcRenderer.invoke('workspace:selectRoot'),
  scanWorkspace: (rootDir: string, forceRefresh = false) =>
    ipcRenderer.invoke('workspace:scan', rootDir, forceRefresh),
  onScanProgress: (callback) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      payload: ScanProgressPayload
    ) => {
      callback(payload);
    };
    ipcRenderer.on('workspace:scanProgress', listener);
    return () => {
      ipcRenderer.removeListener('workspace:scanProgress', listener);
    };
  },
  startWatching: (rootDir: string) => ipcRenderer.invoke('workspace:watchStart', rootDir),
  stopWatching: () => ipcRenderer.invoke('workspace:watchStop'),

  onWorkspaceChanged: (callback) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      payload: { rootDir: string; event: string; changedPath: string }
    ) => {
      callback(payload);
    };
    ipcRenderer.on('workspace:changed', listener);
    return () => {
      ipcRenderer.removeListener('workspace:changed', listener);
    };
  },

  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (partial: Partial<AppSettings>) =>
    ipcRenderer.invoke('settings:update', partial),

  openFile: (filePath: string) => ipcRenderer.invoke('shell:openFile', filePath),
  revealInExplorer: (targetPath: string) => ipcRenderer.invoke('shell:reveal', targetPath),
  openFolderInExplorer: (folderPath: string) =>
    ipcRenderer.invoke('shell:openFolder', folderPath),
  copyToClipboard: (text: string) => ipcRenderer.invoke('shell:copyText', text),

  createFolder: (parentDir: string, folderName: string) =>
    ipcRenderer.invoke('fs:createFolder', parentDir, folderName),
  createTemplateFolders: (parentDir: string, folderNames: string[]) =>
    ipcRenderer.invoke('fs:createTemplateFolders', parentDir, folderNames),
  previewCreateProject: (request: CreateProjectRequest) =>
    ipcRenderer.invoke('fs:previewCreateProject', request),
  createProject: (request: CreateProjectRequest) =>
    ipcRenderer.invoke('fs:createProject', request),
  duplicateAndBump: (filePath: string, bumpType: 'revision' | 'version') =>
    ipcRenderer.invoke('fs:duplicateAndBump', filePath, bumpType),
  renameFilesWithAssistant: (items: RenameFileItemRequest[]) =>
    ipcRenderer.invoke('fs:renameFiles', items),

  organizeByFileType: (directory: string) =>
    ipcRenderer.invoke('fs:organizeByFileType', directory),
  undoOrganize: (operation: OrganizeResult) =>
    ipcRenderer.invoke('fs:undoOrganize', operation),
  moveFilesToTrash: (filePaths: string[]) =>
    ipcRenderer.invoke('fs:moveToTrash', filePaths),

  selectZipFile: () => ipcRenderer.invoke('zip:selectFile'),
  analyzeZipFile: (zipPath: string, existingClients: string[]) =>
    ipcRenderer.invoke('zip:analyze', zipPath, existingClients),
  extractZipToProject: (request: ExtractZipRequest) =>
    ipcRenderer.invoke('zip:extractToProject', request),
  selectFilesToUpload: () => ipcRenderer.invoke('files:selectToUpload'),
  stageDroppedFiles: (files: Array<{ name: string; data: Uint8Array }>) =>
    ipcRenderer.invoke('files:stageDropped', files),
  uploadFilesToProject: (request: UploadFilesRequest) =>
    ipcRenderer.invoke('files:uploadToProject', request),
  getCanvaLinks: (projectDir: string) => ipcRenderer.invoke('canva:getLinks', projectDir),
  saveCanvaLinks: (request: SaveCanvaLinksRequest) =>
    ipcRenderer.invoke('canva:saveLinks', request),

  getPathForFile: (file: File) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return '';
    }
  },

  getMediaUrl: (filePath: string, mtimeMs?: number, thumb = true) => {
    const params = new URLSearchParams({
      path: filePath,
      thumb: thumb ? '1' : '0',
    });
    if (mtimeMs) {
      params.set('v', String(Math.floor(mtimeMs)));
    }
    return `kimp-media://asset?${params.toString()}`;
  },

  startNativeFileDrag: (payload) => {
    ipcRenderer.send('files:start-native-drag', payload);
  },

  windowMinimize: () => ipcRenderer.invoke('window:minimize'),
  windowToggleMaximize: () => ipcRenderer.invoke('window:toggleMaximize'),
  windowIsMaximized: () => ipcRenderer.invoke('window:isMaximized'),
  windowClose: () => ipcRenderer.invoke('window:close'),
  onWindowMaximizedChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, isMax: boolean) => {
      callback(isMax);
    };
    ipcRenderer.on('window:maximizedChanged', listener);
    return () => {
      ipcRenderer.removeListener('window:maximizedChanged', listener);
    };
  },

  getUpdateStatus: () => ipcRenderer.invoke('app:getUpdateStatus'),
  checkForUpdates: () => ipcRenderer.invoke('app:checkForUpdates'),
  installUpdate: () => ipcRenderer.invoke('app:installUpdate'),
  onUpdateStatus: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, status: AppUpdateStatus) => {
      callback(status);
    };
    ipcRenderer.on('app:updateStatus', listener);
    return () => {
      ipcRenderer.removeListener('app:updateStatus', listener);
    };
  },
};

contextBridge.exposeInMainWorld('kimp', api);

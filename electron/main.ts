import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  nativeImage,
  net,
  protocol,
  shell,
} from 'electron';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import zlib from 'node:zlib';
import { autoUpdater } from 'electron-updater';
import { ConfigStore } from './store';
import { scanWorkspaceDirectory } from './scanner';
import { WorkspaceWatcher } from './watcher';
import {
  assertWithinRoot,
  createPhysicalFolder,
  createProjectHierarchy,
  createTemplateFolders,
  duplicateAndBumpFile,
  organizeDirectoryByFileType,
  readCanvaLinks,
  renameFilesWithAssistant,
  resolveProjectHierarchyPath,
  saveCanvaLinks,
  undoOrganizeOperation,
  uploadFilesToProject,
} from './fileOps';
import { analyzeZipArchive, extractZipArchiveToProject } from './zipOps';
import type {
  AppSettings,
  AppUpdateStatus,
  CreateProjectRequest,
  ExtractZipRequest,
  OrganizeResult,
  RenameFileItemRequest,
  SaveCanvaLinksRequest,
  UploadFilesRequest,
  UserCreatedProjectRecord,
  WorkspaceScanResult,
} from '../src/shared/types';

// Must be called before app is ready so kimp-media:// works cleanly with fetch/img
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'kimp-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      bypassCSP: false,
      stream: true,
    },
  },
]);

let mainWindow: BrowserWindow | null = null;
let configStore: ConfigStore;
const workspaceWatcher = new WorkspaceWatcher();
let activeRootDir: string | null = null;

// In-memory scan cache keyed by normalized root directory until chokidar or mutation invalidates it
const scanCache = new Map<string, WorkspaceScanResult>();

function normalizeCacheKey(dir: string): string {
  const resolved = path.resolve(dir);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function invalidateScanCache(dir?: string | null): void {
  if (!dir) {
    scanCache.clear();
    return;
  }
  scanCache.delete(normalizeCacheKey(dir));
}

async function addUserCreatedFolders(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const settings = await configStore.load();
  const existing = settings.userCreatedFolders ?? [];
  const merged = new Map<string, string>();
  for (const p of [...existing, ...paths]) {
    merged.set(normalizeCacheKey(p), path.resolve(p));
  }
  await configStore.update({ userCreatedFolders: Array.from(merged.values()) });
}

async function addUserCreatedProject(record: UserCreatedProjectRecord): Promise<void> {
  const settings = await configStore.load();
  const existing = settings.userCreatedProjects ?? [];
  const merged = new Map<string, UserCreatedProjectRecord>();
  for (const p of existing) {
    merged.set(normalizeCacheKey(p.folderPath), p);
  }
  merged.set(normalizeCacheKey(record.folderPath), {
    ...record,
    folderPath: path.resolve(record.folderPath),
  });
  await configStore.update({ userCreatedProjects: Array.from(merged.values()) });
}

// Small in-memory thumbnail cache keyed by `${filePath}|${mtime}`
const thumbnailCache = new Map<string, { data: Buffer; mime: string }>();
const MAX_THUMB_CACHE_ENTRIES = 350;

// Bounded concurrency queue for thumbnail generation so Electron main thread stays responsive
let activeThumbJobs = 0;
const MAX_CONCURRENT_THUMB_JOBS = 3;
const thumbQueue: Array<() => void> = [];

function acquireThumbSlot(): Promise<void> {
  if (activeThumbJobs < MAX_CONCURRENT_THUMB_JOBS) {
    activeThumbJobs++;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    thumbQueue.push(() => {
      activeThumbJobs++;
      resolve();
    });
  });
}

function releaseThumbSlot(): void {
  activeThumbJobs = Math.max(0, activeThumbJobs - 1);
  const next = thumbQueue.shift();
  if (next) next();
}

const PREVIEWABLE_EXTS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.svg',
  '.pdf',
  '.ai',
  '.psd',
  '.fig',
]);

/**
 * Extracts `thumbnail.png` from a `.fig` file (which is a standard ZIP archive)
 * without external dependencies.
 */
function extractFigThumbnail(buf: Buffer): Buffer | null {
  let offset = 0;
  while (offset + 30 <= buf.length) {
    // ZIP local file header signature: 0x04034b50
    if (buf.readUInt32LE(offset) !== 0x04034b50) break;
    const compression = buf.readUInt16LE(offset + 8);
    const compressedSize = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;
    if (dataStart + compressedSize > buf.length) break;

    const entryName = buf.toString('utf8', nameStart, nameStart + nameLen);
    if (entryName === 'thumbnail.png' && compressedSize > 0) {
      const payload = buf.subarray(dataStart, dataStart + compressedSize);
      if (compression === 0) return Buffer.from(payload);
      if (compression === 8) {
        try {
          return zlib.inflateRawSync(payload);
        } catch {
          return null;
        }
      }
      return null;
    }
    offset = dataStart + compressedSize;
  }
  return null;
}

/**
 * Scans the header/resource section of a PSD or AI file for an embedded JPEG preview.
 */
function extractEmbeddedJpeg(buf: Buffer): Buffer | null {
  const soi = buf.indexOf(Buffer.from([0xff, 0xd8, 0xff]));
  if (soi < 0) return null;
  const eoi = buf.indexOf(Buffer.from([0xff, 0xd9]), soi + 3);
  if (eoi < 0) return null;
  const slice = buf.subarray(soi, eoi + 2);
  return slice.length > 512 ? Buffer.from(slice) : null;
}

function registerMediaProtocol(): void {
  protocol.handle('kimp-media', async (request) => {
    try {
      const parsedUrl = new URL(request.url);
      const rawPath = parsedUrl.searchParams.get('path');
      const wantsThumb = parsedUrl.searchParams.get('thumb') !== '0';
      const versionTag = parsedUrl.searchParams.get('v') ?? '0';

      if (!rawPath) {
        return new Response('Missing path parameter', { status: 400 });
      }

      const resolved = path.resolve(rawPath);
      if (activeRootDir) {
        assertWithinRoot(resolved, activeRootDir);
      }

      const ext = path.extname(resolved).toLowerCase();
      if (!PREVIEWABLE_EXTS.has(ext)) {
        return new Response('Unsupported media type', { status: 415 });
      }

      const cacheKey = `${resolved}|${versionTag}|${wantsThumb ? 't' : 'f'}`;
      const cached = thumbnailCache.get(cacheKey);
      if (cached) {
        return new Response(new Uint8Array(cached.data), {
          status: 200,
          headers: {
            'Content-Type': cached.mime,
            'Cache-Control': 'private, max-age=3600',
            'Access-Control-Allow-Origin': '*',
          },
        });
      }

      const isRasterImage =
        ext === '.jpg' ||
        ext === '.jpeg' ||
        ext === '.png' ||
        ext === '.webp' ||
        ext === '.gif' ||
        ext === '.svg';

      // Stream all raster images directly via net.fetch (zero-copy, async, supports CMYK JPEGs, WebP, GIF)
      if (isRasterImage) {
        const resp = await net.fetch(pathToFileURL(resolved).toString());
        const headers = new Headers(resp.headers);
        headers.set('Access-Control-Allow-Origin', '*');
        return new Response(resp.body, { status: resp.status, headers });
      }

      // Raw stream mode (used by PDF.js in renderer for .pdf / .ai page-1 rendering)
      if (!wantsThumb && (ext === '.pdf' || ext === '.ai')) {
        const resp = await net.fetch(pathToFileURL(resolved).toString());
        const headers = new Headers(resp.headers);
        headers.set('Access-Control-Allow-Origin', '*');
        return new Response(resp.body, { status: resp.status, headers });
      }

      const stat = await fs.stat(resolved);

      // Generate a fast non-blocking thumbnail for PDF, AI, PSD, and FIG
      await acquireThumbSlot();
      try {
        const cachedAfterWait = thumbnailCache.get(cacheKey);
        if (cachedAfterWait) {
          return new Response(new Uint8Array(cachedAfterWait.data), {
            status: 200,
            headers: {
              'Content-Type': cachedAfterWait.mime,
              'Cache-Control': 'private, max-age=3600',
              'Access-Control-Allow-Origin': '*',
            },
          });
        }

        // 1. Prefer OS async thumbnailer (handles PDF and installed AI/PSD/FIG codecs)
        try {
          const osThumb = await nativeImage.createThumbnailFromPath(resolved, {
            width: 440,
            height: 300,
          });
          if (!osThumb.isEmpty()) {
            const outBuf = osThumb.toJPEG(80);
            const mime = 'image/jpeg';
            addToThumbCache(cacheKey, outBuf, mime);
            return new Response(new Uint8Array(outBuf), {
              status: 200,
              headers: {
                'Content-Type': mime,
                'Cache-Control': 'private, max-age=3600',
                'Access-Control-Allow-Origin': '*',
              },
            });
          }
        } catch {
          // Fall back to format-specific extraction below
        }

        // 2. .fig ZIP thumbnail.png extraction
        if (ext === '.fig') {
          const figBuf = await fs.readFile(resolved);
          const pngThumb = extractFigThumbnail(figBuf);
          if (pngThumb) {
            addToThumbCache(cacheKey, pngThumb, 'image/png');
            return new Response(new Uint8Array(pngThumb), {
              status: 200,
              headers: {
                'Content-Type': 'image/png',
                'Cache-Control': 'private, max-age=3600',
                'Access-Control-Allow-Origin': '*',
              },
            });
          }
          return new Response('No embedded thumbnail', { status: 404 });
        }

        // 3. .psd / .ai embedded JPEG preview extraction (first 2 MB)
        if (ext === '.psd' || ext === '.ai') {
          const fh = await fs.open(resolved, 'r');
          try {
            const headLen = Math.min(stat.size, 2 * 1024 * 1024);
            const headBuf = Buffer.alloc(headLen);
            await fh.read(headBuf, 0, headLen, 0);
            const embeddedJpg = extractEmbeddedJpeg(headBuf);
            if (embeddedJpg) {
              addToThumbCache(cacheKey, embeddedJpg, 'image/jpeg');
              return new Response(new Uint8Array(embeddedJpg), {
                status: 200,
                headers: {
                  'Content-Type': 'image/jpeg',
                  'Cache-Control': 'private, max-age=3600',
                  'Access-Control-Allow-Origin': '*',
                },
              });
            }
          } finally {
            await fh.close();
          }
          return new Response('No embedded thumbnail', { status: 404 });
        }

        return new Response('No OS thumbnail available', { status: 404 });
      } finally {
        releaseThumbSlot();
      }
    } catch (err) {
      console.warn('[kimp-media] Failed to serve image:', err);
      return new Response('Image unavailable', { status: 404 });
    }
  });
}

function addToThumbCache(key: string, data: Buffer, mime: string): void {
  if (thumbnailCache.size >= MAX_THUMB_CACHE_ENTRIES) {
    const oldestKey = thumbnailCache.keys().next().value;
    if (oldestKey) thumbnailCache.delete(oldestKey);
  }
  thumbnailCache.set(key, { data, mime });
}

function registerIpcHandlers(): void {
  ipcMain.handle('workspace:selectRoot', async () => {
    const options: Electron.OpenDialogOptions = {
      title: 'Select Creative Asset Root Folder',
      properties: ['openDirectory', 'createDirectory'],
    };
    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, options)
      : await dialog.showOpenDialog(options);
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    const chosen = path.resolve(result.filePaths[0]);
    activeRootDir = chosen;
    await configStore.update({ lastRootDir: chosen });
    return chosen;
  });

  ipcMain.handle(
    'workspace:scan',
    async (_event, rootDir: string, forceRefresh = false) => {
      const resolved = path.resolve(rootDir);
      activeRootDir = resolved;
      const cacheKey = normalizeCacheKey(resolved);

      if (!forceRefresh) {
        const cached = scanCache.get(cacheKey);
        if (cached) {
          return cached;
        }
      }

      const settings = await configStore.load();
      const userCreatedFolders = settings.userCreatedFolders ?? [];
      const userCreatedProjects = settings.userCreatedProjects ?? [];

      const result = await scanWorkspaceDirectory(resolved, {
        userCreatedFolders,
        userCreatedProjects,
        onProgress: (progress) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('workspace:scanProgress', progress);
          }
        },
      });

      scanCache.set(cacheKey, result);
      return result;
    }
  );

  ipcMain.handle('workspace:watchStart', async (_event, rootDir: string) => {
    const resolved = path.resolve(rootDir);
    activeRootDir = resolved;
    await workspaceWatcher.start(resolved, (payload) => {
      invalidateScanCache(resolved);
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('workspace:changed', payload);
      }
    });
  });

  ipcMain.handle('workspace:watchStop', async () => {
    await workspaceWatcher.stop();
  });

  ipcMain.handle('settings:get', async () => {
    return configStore.load();
  });

  ipcMain.handle('settings:update', async (_event, partial: Partial<AppSettings>) => {
    return configStore.update(partial);
  });

  ipcMain.handle('shell:openFile', async (_event, filePath: string) => {
    const resolved = path.resolve(filePath);
    if (activeRootDir) assertWithinRoot(resolved, activeRootDir);
    const errMsg = await shell.openPath(resolved);
    return errMsg ? { ok: false, error: errMsg } : { ok: true };
  });

  ipcMain.handle('shell:reveal', async (_event, targetPath: string) => {
    const resolved = path.resolve(targetPath);
    if (activeRootDir) assertWithinRoot(resolved, activeRootDir);

    if (process.platform === 'win32') {
      try {
        await fs.access(resolved);
        const child = spawn('explorer.exe', [`/select,"${resolved}"`], {
          detached: true,
          stdio: 'ignore',
          windowsVerbatimArguments: true,
        });
        child.unref();
        return;
      } catch {
        await shell.openPath(path.dirname(resolved));
        return;
      }
    }

    shell.showItemInFolder(resolved);
  });

  ipcMain.handle('shell:openFolder', async (_event, folderPath: string) => {
    const resolved = path.resolve(folderPath);
    if (activeRootDir) assertWithinRoot(resolved, activeRootDir);

    if (process.platform === 'win32') {
      try {
        await fs.access(resolved);
        const child = spawn('explorer.exe', [`"${resolved}"`], {
          detached: true,
          stdio: 'ignore',
          windowsVerbatimArguments: true,
        });
        child.unref();
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Folder not found',
        };
      }
    }

    const errMsg = await shell.openPath(resolved);
    return errMsg ? { ok: false, error: errMsg } : { ok: true };
  });

  ipcMain.handle('shell:copyText', async (_event, text: string) => {
    clipboard.writeText(text);
  });

  ipcMain.handle('fs:createFolder', async (_event, parentDir: string, folderName: string) => {
    const resolvedParent = path.resolve(parentDir);
    if (activeRootDir) assertWithinRoot(resolvedParent, activeRootDir);
    const res = await createPhysicalFolder(resolvedParent, folderName);
    await addUserCreatedFolders([res.fullPath]);
    invalidateScanCache(activeRootDir);
    return res;
  });


  ipcMain.handle(
    'fs:createTemplateFolders',
    async (_event, parentDir: string, folderNames: string[]) => {
      const resolvedParent = path.resolve(parentDir);
      if (activeRootDir) assertWithinRoot(resolvedParent, activeRootDir);
      const res = await createTemplateFolders(resolvedParent, folderNames);
      const createdFullPaths = [...res.created, ...res.existed].map((name) =>
        path.join(res.directory, name)
      );
      await addUserCreatedFolders(createdFullPaths);
      invalidateScanCache(activeRootDir);
      return res;
    }
  );

  ipcMain.handle(
    'fs:previewCreateProject',
    async (_event, request: CreateProjectRequest) => {
      const resolvedRoot = path.resolve(request.rootDir);
      if (activeRootDir) assertWithinRoot(resolvedRoot, activeRootDir);
      return resolveProjectHierarchyPath({ ...request, rootDir: resolvedRoot });
    }
  );

  ipcMain.handle(
    'fs:createProject',
    async (_event, request: CreateProjectRequest) => {
      const resolvedRoot = path.resolve(request.rootDir);
      if (activeRootDir) assertWithinRoot(resolvedRoot, activeRootDir);
      const res = await createProjectHierarchy({ ...request, rootDir: resolvedRoot });

      // Persist created project + level folders + custom subfolders so empty new projects remain visible
      const pathsToTrack = [
        ...res.levels.map((l) => l.fullPath),
        ...res.createdPaths,
      ];
      await addUserCreatedFolders(pathsToTrack);
      await addUserCreatedProject({
        clientName: res.clientName,
        projectName: res.projectName,
        folderPath: res.projectPath,
        dateStr: res.dateStr,
        createdAt: Date.now(),
      });

      invalidateScanCache(activeRootDir);
      return res;
    }
  );

  ipcMain.handle(
    'fs:duplicateAndBump',
    async (_event, filePath: string, bumpType: 'revision' | 'version') => {
      const resolved = path.resolve(filePath);
      if (activeRootDir) assertWithinRoot(resolved, activeRootDir);
      const res = await duplicateAndBumpFile(resolved, bumpType);
      invalidateScanCache(activeRootDir);
      return res;
    }
  );

  ipcMain.handle('fs:renameFiles', async (_event, items: RenameFileItemRequest[]) => {
    for (const item of items) {
      if (activeRootDir) {
        assertWithinRoot(path.resolve(item.targetDir), activeRootDir);
      }
    }
    const res = await renameFilesWithAssistant(items);
    invalidateScanCache(activeRootDir);
    return res;
  });


  ipcMain.handle('fs:organizeByFileType', async (_event, directory: string) => {
    const resolved = path.resolve(directory);
    if (activeRootDir) assertWithinRoot(resolved, activeRootDir);
    const res = await organizeDirectoryByFileType(resolved);
    invalidateScanCache(activeRootDir);
    return res;
  });


  ipcMain.handle('fs:undoOrganize', async (_event, operation: OrganizeResult) => {
    if (activeRootDir) assertWithinRoot(path.resolve(operation.directory), activeRootDir);
    const res = await undoOrganizeOperation(operation);
    invalidateScanCache(activeRootDir);
    return res;
  });


  ipcMain.handle('fs:moveToTrash', async (_event, filePaths: string[]) => {
    const trashedPaths: string[] = [];
    const failed: Array<{ path: string; error: string }> = [];

    if (!Array.isArray(filePaths)) {
      return { trashedPaths, failed };
    }

    const seen = new Set<string>();
    for (const rawPath of filePaths) {
      if (typeof rawPath !== 'string' || !rawPath.trim()) continue;
      const resolved = path.resolve(rawPath);
      const key = process.platform === 'win32' ? resolved.toLowerCase() : resolved;
      if (seen.has(key)) continue;
      seen.add(key);

      try {
        if (activeRootDir) {
          assertWithinRoot(resolved, activeRootDir);
        }
        const st = await fs.stat(resolved);
        if (!st.isFile()) {
          failed.push({ path: resolved, error: 'Only files can be moved to Recycle Bin.' });
          continue;
        }
        // Strictly move to OS Recycle Bin / Trash — never permanently delete
        await shell.trashItem(resolved);
        trashedPaths.push(resolved);
      } catch (err) {
        failed.push({
          path: resolved,
          error: err instanceof Error ? err.message : 'Failed to move file to Recycle Bin.',
        });
      }
    }

    if (trashedPaths.length > 0) {
      invalidateScanCache(activeRootDir);
    }

    return { trashedPaths, failed };
  });

  ipcMain.handle('window:minimize', () => {
    mainWindow?.minimize();
  });

  ipcMain.handle('window:toggleMaximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    }
    mainWindow.maximize();
    return true;
  });

  ipcMain.handle('window:isMaximized', () => {
    return mainWindow?.isMaximized() ?? false;
  });

  ipcMain.handle('window:close', () => {
    mainWindow?.close();
  });

  ipcMain.handle('app:getUpdateStatus', () => {
    return currentUpdateStatus;
  });

  ipcMain.handle('app:checkForUpdates', async () => {
    if (!app.isPackaged) {
      return broadcastUpdateStatus({
        state: 'unavailable-dev',
        currentVersion: app.getVersion(),
      });
    }
    try {
      await autoUpdater.checkForUpdates();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to check for updates';
      if (isNoPublishedReleasesError(message)) {
        return broadcastUpdateStatus({
          state: 'not-available',
          currentVersion: app.getVersion(),
        });
      }
      return broadcastUpdateStatus({
        state: 'error',
        currentVersion: app.getVersion(),
        message,
      });
    }
    return currentUpdateStatus;
  });

  ipcMain.handle('app:installUpdate', async () => {
    if (app.isPackaged && currentUpdateStatus.state === 'downloaded') {
      isQuittingForUpdate = true;
      try {
        await workspaceWatcher.stop();
      } catch {
        // Proceed with silent install even if watcher already stopped
      }
      setImmediate(() => {
        // isSilent = true (no setup wizard), isForceRunAfter = true (relaunch automatically)
        autoUpdater.quitAndInstall(true, true);
      });
    }
  });

  ipcMain.handle('zip:selectFile', async () => {
    const win = mainWindow ?? BrowserWindow.getFocusedWindow();
    const options: Electron.OpenDialogOptions = {
      title: 'Select ZIP Archive to Import',
      properties: ['openFile'],
      filters: [{ name: 'ZIP Archives', extensions: ['zip'] }],
    };
    const res = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options);
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  });

  ipcMain.handle('zip:analyze', async (_event, zipPath: string, existingClients: string[] = []) => {
    return analyzeZipArchive(zipPath, existingClients);
  });

  ipcMain.handle('zip:extractToProject', async (_event, request: ExtractZipRequest) => {
    if (activeRootDir) {
      assertWithinRoot(request.rootDir, activeRootDir);
    }
    const res = await extractZipArchiveToProject(request);
    if (res.createdPaths.length > 0) {
      await addUserCreatedFolders(res.createdPaths);
    }
    await addUserCreatedProject({
      clientName: res.clientName,
      projectName: res.projectName,
      folderPath: res.projectPath,
      dateStr: res.dateStr,
      createdAt: Date.now(),
    });
    invalidateScanCache(activeRootDir);
    return res;
  });


  ipcMain.handle('files:selectToUpload', async () => {
    const win = mainWindow ?? BrowserWindow.getFocusedWindow();
    const options: Electron.OpenDialogOptions = {
      title: 'Select Files to Upload',
      properties: ['openFile', 'multiSelections'],
    };
    const res = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options);
    if (res.canceled) return [];
    return res.filePaths;
  });

  ipcMain.handle(
    'files:stageDropped',
    async (_event, files: Array<{ name: string; data: Uint8Array }>) => {
      const stageDir = path.join(os.tmpdir(), `kimp-drop-${Date.now()}`);
      await fs.mkdir(stageDir, { recursive: true });
      const stagedPaths: string[] = [];
      for (const f of files) {
        const safeName = path.basename(f.name || 'dropped-file');
        const dest = path.join(stageDir, safeName);
        await fs.writeFile(dest, Buffer.from(f.data));
        stagedPaths.push(dest);
      }
      return stagedPaths;
    }
  );

  ipcMain.handle('files:uploadToProject', async (_event, request: UploadFilesRequest) => {
    if (activeRootDir) {
      assertWithinRoot(request.rootDir, activeRootDir);
    }
    const res = await uploadFilesToProject(request);
    if (res.createdPaths.length > 0) {
      await addUserCreatedFolders(res.createdPaths);
    }
    await addUserCreatedProject({
      clientName: res.clientName,
      projectName: res.projectName,
      folderPath: res.projectPath,
      dateStr: res.dateStr,
      createdAt: Date.now(),
    });
    invalidateScanCache(activeRootDir);
    return res;
  });


  ipcMain.handle('canva:getLinks', async (_event, projectDir: string) => {
    if (activeRootDir) {
      assertWithinRoot(projectDir, activeRootDir);
    }
    return readCanvaLinks(projectDir);
  });

  ipcMain.handle('canva:saveLinks', async (_event, request: SaveCanvaLinksRequest) => {
    if (activeRootDir) {
      assertWithinRoot(request.projectDir, activeRootDir);
    }
    return saveCanvaLinks(request);
  });

  ipcMain.on(
    'files:start-native-drag',
    (event, payload: { filePaths?: unknown; iconDataUrl?: unknown } | undefined) => {
      if (!payload || !Array.isArray(payload.filePaths)) return;

      const seen = new Set<string>();
      const validPaths: string[] = [];

      for (const raw of payload.filePaths) {
        if (typeof raw !== 'string' || !raw.trim()) continue;
        const resolved = path.resolve(raw);
        if (seen.has(resolved)) continue;
        try {
          if (activeRootDir) {
            assertWithinRoot(resolved, activeRootDir);
          }
          if (fsSync.existsSync(resolved) && fsSync.statSync(resolved).isFile()) {
            seen.add(resolved);
            validPaths.push(resolved);
          }
        } catch {
          // Ignore invalid, missing, or out-of-root paths
        }
      }

      if (validPaths.length === 0) return;

      let dragIcon: Electron.NativeImage | null = null;
      if (
        typeof payload.iconDataUrl === 'string' &&
        payload.iconDataUrl.startsWith('data:image/png;base64,')
      ) {
        const candidate = nativeImage.createFromDataURL(payload.iconDataUrl);
        if (!candidate.isEmpty()) {
          dragIcon = candidate;
        }
      }

      if (!dragIcon) {
        dragIcon = createFallbackDragIcon();
      }

      event.sender.startDrag({
        file: validPaths[0],
        files: validPaths,
        icon: dragIcon,
      });
    }
  );
}

function createFallbackDragIcon(): Electron.NativeImage {
  const width = 24;
  const height = 24;
  const buf = Buffer.alloc(width * height * 4);
  for (let i = 0; i < buf.length; i += 4) {
    // BGRA for #1a9383
    buf[i] = 0x83;
    buf[i + 1] = 0x93;
    buf[i + 2] = 0x1a;
    buf[i + 3] = 0xff;
  }
  return nativeImage.createFromBitmap(buf, { width, height });
}

function createMainWindow(): void {
  const iconPath = path.join(__dirname, '../build/icon.png');

  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1024,
    minHeight: 680,
    frame: false,
    backgroundColor: '#eef3f2',
    title: 'Kimp File Manager',
    autoHideMenuBar: true,
    ...(fsSync.existsSync(iconPath) ? { icon: iconPath } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('file://')) {
      event.preventDefault();
    }
  });

  mainWindow.on('maximize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('window:maximizedChanged', true);
    }
  });

  mainWindow.on('unmaximize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('window:maximizedChanged', false);
    }
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    console.log(`[kimp] Loading dev URL: ${devUrl}`);
    void mainWindow.webContents.session.clearCache().finally(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        void mainWindow.loadURL(devUrl);
      }
    });
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

let currentUpdateStatus: AppUpdateStatus = {
  state: 'idle',
  currentVersion: app.getVersion(),
};
let pendingUpdateVersion = '';
let isQuittingForUpdate = false;

function isNoPublishedReleasesError(message: string): boolean {
  const lower = message.toLowerCase();
  return lower.includes('no published versions') || lower.includes('404');
}

function broadcastUpdateStatus(next: AppUpdateStatus): AppUpdateStatus {
  currentUpdateStatus = next;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('app:updateStatus', next);
  }
  return next;
}

function initAutoUpdater(): void {
  if (!app.isPackaged) return;

  const currentVersion = app.getVersion();
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.autoRunAppAfterInstall = true;

  autoUpdater.on('checking-for-update', () => {
    broadcastUpdateStatus({ state: 'checking', currentVersion });
  });

  autoUpdater.on('update-available', (info) => {
    pendingUpdateVersion = info.version;
    broadcastUpdateStatus({ state: 'available', currentVersion, version: info.version });
  });

  autoUpdater.on('download-progress', (progress) => {
    broadcastUpdateStatus({
      state: 'downloading',
      currentVersion,
      version: pendingUpdateVersion || currentVersion,
      percent: Math.round(progress.percent),
    });
  });

  autoUpdater.on('update-not-available', () => {
    broadcastUpdateStatus({ state: 'not-available', currentVersion });
  });

  autoUpdater.on('error', (err) => {
    const message = err?.message ?? 'Failed to check for updates';
    console.error('[autoUpdater] Update error:', message);
    if (isNoPublishedReleasesError(message)) {
      broadcastUpdateStatus({ state: 'not-available', currentVersion });
      return;
    }
    broadcastUpdateStatus({
      state: 'error',
      currentVersion,
      message,
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    pendingUpdateVersion = info.version;
    broadcastUpdateStatus({ state: 'downloaded', currentVersion, version: info.version });
  });

  const check = () => {
    autoUpdater.checkForUpdates().catch((err) => {
      console.error('[autoUpdater] Check failed:', err?.message ?? err);
    });
  };

  setTimeout(check, 4000).unref();
  setInterval(check, 4 * 60 * 60 * 1000).unref();
}

app.whenReady().then(async () => {
  configStore = new ConfigStore(path.join(app.getPath('userData'), 'kimp-config.json'));
  const settings = await configStore.load();
  if (settings.lastRootDir) {
    activeRootDir = settings.lastRootDir;
  }

  registerMediaProtocol();
  registerIpcHandlers();
  createMainWindow();
  initAutoUpdater();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', async () => {
  await workspaceWatcher.stop();
  if (!isQuittingForUpdate && process.platform !== 'darwin') {
    app.quit();
  }
});

import fs from 'node:fs/promises';
import path from 'node:path';
import {
  ScannedFile,
  ScannedFolder,
  ScanProgressPayload,
  UserCreatedProjectRecord,
  WorkspaceScanResult,
} from '../src/shared/types';
import {
  extractExtension,
  extractFolderContext,
  isImagePreviewExtension,
  isSupportedExtension,
  parseCreativeFilename,
} from '../src/shared/parser';

const IGNORED_FILES = new Set([
  '.ds_store',
  'thumbs.db',
  'desktop.ini',
  '.localized',
  'canva-links.txt',
]);

const IGNORED_DIRS = new Set([
  '.git',
  '.svn',
  '.hg',
  'node_modules',
  '__macosx',
  '$recycle.bin',
  'system volume information',
]);

export function shouldIgnoreEntry(name: string, isDir: boolean): boolean {
  const lower = name.toLowerCase();
  if (isDir) {
    return lower.startsWith('.') || IGNORED_DIRS.has(lower);
  }
  return lower.startsWith('~$') || IGNORED_FILES.has(lower);
}

function normalizeFolderKey(p: string): string {
  const resolved = path.resolve(p).replace(/\\/g, '/').replace(/\/+$/, '');
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) return [];
  const results = new Array<R>(items.length);
  let nextIdx = 0;

  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const current = nextIdx++;
      if (current >= items.length) break;
      results[current] = await fn(items[current]);
    }
  });

  await Promise.all(workers);
  return results;
}

export interface ScanOptions {
  userCreatedFolders?: Iterable<string>;
  userCreatedProjects?: UserCreatedProjectRecord[];
  onProgress?: (progress: ScanProgressPayload) => void;
}

/**
 * File-first, bottom-up workspace scanner with bounded-concurrency I/O:
 * 1. Recursively walks the directory tree (skipping hidden/system directories).
 * 2. Parses every file strictly against Section 2 naming rules BEFORE stat'ing or validating folders.
 * 3. Only runs `fs.stat()` on valid files and valid folders (batched concurrently).
 * 4. Marks folders as Valid bottom-up ONLY if they contain >= 1 matching file
 *    (or are user-created subfolders inside an already-valid parent).
 */
export async function scanWorkspaceDirectory(
  rootDir: string,
  options: ScanOptions = {}
): Promise<WorkspaceScanResult> {
  const resolvedRoot = path.resolve(rootDir);
  const rootStat = await fs.stat(resolvedRoot);
  if (!rootStat.isDirectory()) {
    throw new Error(`Selected path is not a directory: ${resolvedRoot}`);
  }

  const userCreatedSet = new Set<string>();
  if (options.userCreatedFolders) {
    for (const dirPath of options.userCreatedFolders) {
      userCreatedSet.add(normalizeFolderKey(dirPath));
    }
  }

  const rootNormKey = normalizeFolderKey(resolvedRoot);
  const projectRecordByKey = new Map<string, UserCreatedProjectRecord>();
  for (const rec of options.userCreatedProjects ?? []) {
    const k = normalizeFolderKey(rec.folderPath);
    if (k === rootNormKey || k.startsWith(`${rootNormKey}/`)) {
      projectRecordByKey.set(k, rec);
      userCreatedSet.add(k);
    }
  }
  const existingUserCreatedProjects: UserCreatedProjectRecord[] = [];
  const seenExistingProjects = new Set<string>();

  const validFiles: ScannedFile[] = [];
  const unmatchedFiles: ScannedFile[] = [];
  const validFolders: ScannedFolder[] = [];
  let totalScannedFiles = 0;
  let ignoredFileCount = 0;
  let lastProgressAt = 0;

  const emitProgress = (currentFolder: string, force = false) => {
    if (!options.onProgress) return;
    const now = Date.now();
    if (!force && now - lastProgressAt < 120) return;
    lastProgressAt = now;
    options.onProgress({
      rootDir: resolvedRoot,
      scannedFiles: totalScannedFiles,
      validFiles: validFiles.length,
      currentFolder,
    });
  };

  interface DirWalkResult {
    directValidFiles: number;
    validSubfolderCount: number;
    totalValidFiles: number;
    hasUserCreatedProject: boolean;
  }

  async function walkDir(
    dirPath: string,
    isRoot: boolean,
    ancestorFolderNames: string[],
    insideUserCreatedProject = false
  ): Promise<DirWalkResult> {
    const dirNormKey = normalizeFolderKey(dirPath);
    const matchedProjectRec = projectRecordByKey.get(dirNormKey);
    const isThisUserCreatedProject = Boolean(matchedProjectRec);
    if (matchedProjectRec && !seenExistingProjects.has(dirNormKey)) {
      seenExistingProjects.add(dirNormKey);
      existingUserCreatedProjects.push(matchedProjectRec);
    }
    const nextInsideProject = insideUserCreatedProject || isThisUserCreatedProject;

    let entries;
    try {
      entries = await fs.readdir(dirPath, { withFileTypes: true });
    } catch {
      return {
        directValidFiles: 0,
        validSubfolderCount: 0,
        totalValidFiles: 0,
        hasUserCreatedProject: isThisUserCreatedProject,
      };
    }

    const dirName = isRoot ? path.basename(resolvedRoot) : path.basename(dirPath);
    emitProgress(dirName);

    // Build folder context from full ancestor chain while skipping all year/date/month,
    // extension, template/utility, language, and Revision/Version/Page folders.
    const currentHint = extractFolderContext(ancestorFolderNames);

    const childDirs: Array<{ name: string; fullPath: string; relativePath: string; relativeParentDir: string }> = [];
    const matchedFiles: Array<{
      name: string;
      fullPath: string;
      relativePath: string;
      relativeParentDir: string;
      parsed: NonNullable<ReturnType<typeof parseCreativeFilename>>;
    }> = [];
    const unmatchedInDir: Array<{
      name: string;
      fullPath: string;
      relativePath: string;
      relativeParentDir: string;
    }> = [];

    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;

      const isDir = entry.isDirectory();
      if (shouldIgnoreEntry(entry.name, isDir)) continue;

      const fullPath = path.join(dirPath, entry.name);
      const relativePath = path.relative(resolvedRoot, fullPath).replace(/\\/g, '/');
      const relativeParentDir = path.relative(resolvedRoot, dirPath).replace(/\\/g, '/');

      if (isDir) {
        childDirs.push({ name: entry.name, fullPath, relativePath, relativeParentDir });
      } else if (entry.isFile()) {
        totalScannedFiles++;
        const parsed = parseCreativeFilename(entry.name, currentHint);
        if (!parsed) {
          ignoredFileCount++;
          const lowerName = entry.name.toLowerCase();
          if (!(lowerName.startsWith('~') && lowerName.endsWith('.tmp'))) {
            unmatchedInDir.push({
              name: entry.name,
              fullPath,
              relativePath,
              relativeParentDir,
            });
          }
          continue;
        }
        matchedFiles.push({
          name: entry.name,
          fullPath,
          relativePath,
          relativeParentDir,
          parsed,
        });
      }
    }

    // Batch stat() calls ONLY for valid matching files (never stat ignored files!)
    const scannedMatchedFiles = await mapWithConcurrency(matchedFiles, 24, async (mf) => {
      let size = 0;
      let mtimeMs = 0;
      let birthtimeMs = 0;
      try {
        const st = await fs.stat(mf.fullPath);
        size = st.size;
        mtimeMs = st.mtimeMs;
        birthtimeMs = st.birthtimeMs;
      } catch {
        // Keep zero fallback
      }
      const extension = extractExtension(mf.name);
      const record: ScannedFile = {
        id: mf.fullPath,
        name: mf.name,
        fullPath: mf.fullPath,
        relativePath: mf.relativePath,
        parentDir: dirPath,
        relativeParentDir: mf.relativeParentDir,
        extension,
        extensionUpper: extension.toUpperCase(),
        isSupportedExtension: isSupportedExtension(extension),
        isImagePreviewable: isImagePreviewExtension(extension),
        size,
        mtimeMs,
        birthtimeMs,
        parsed: mf.parsed,
      };
      return record;
    });

    validFiles.push(...scannedMatchedFiles);

    if (unmatchedInDir.length > 0) {
      const scannedUnmatched = await mapWithConcurrency(unmatchedInDir, 24, async (uf) => {
        let size = 0;
        let mtimeMs = 0;
        let birthtimeMs = 0;
        try {
          const st = await fs.stat(uf.fullPath);
          size = st.size;
          mtimeMs = st.mtimeMs;
          birthtimeMs = st.birthtimeMs;
        } catch {
          // Keep zero fallback
        }
        const extension = extractExtension(uf.name);
        const record: ScannedFile = {
          id: uf.fullPath,
          name: uf.name,
          fullPath: uf.fullPath,
          relativePath: uf.relativePath,
          parentDir: dirPath,
          relativeParentDir: uf.relativeParentDir,
          extension,
          extensionUpper: extension.toUpperCase(),
          isSupportedExtension: isSupportedExtension(extension),
          isImagePreviewable: isImagePreviewExtension(extension),
          size,
          mtimeMs,
          birthtimeMs,
          parsed: null,
        };
        return record;
      });
      unmatchedFiles.push(...scannedUnmatched);
    }

    emitProgress(dirName);

    // Traverse child subdirectories concurrently (bounded to 8 at a time)
    const childResults = await mapWithConcurrency(childDirs, 8, async (cd) => {
      const childStats = await walkDir(
        cd.fullPath,
        false,
        [...ancestorFolderNames, cd.name],
        nextInsideProject
      );
      return { cd, childStats };
    });

    const directValidFiles = scannedMatchedFiles.length;
    let validSubfolderCount = 0;
    let totalValidFiles = directValidFiles;
    let hasUserCreatedProject = isThisUserCreatedProject;
    const tentativeUserFolders: ScannedFolder[] = [];

    // Stat only valid folders (and tentative user-created folders / user-created project branches)
    const foldersToStat = childResults.filter(
      ({ cd, childStats }) =>
        childStats.totalValidFiles > 0 ||
        childStats.hasUserCreatedProject ||
        userCreatedSet.has(normalizeFolderKey(cd.fullPath))
    );

    const folderStatsWithMtime = await mapWithConcurrency(
      foldersToStat,
      16,
      async ({ cd, childStats }) => {
        let mtimeMs = 0;
        try {
          const st = await fs.stat(cd.fullPath);
          mtimeMs = st.mtimeMs;
        } catch {
          mtimeMs = 0;
        }
        return { cd, childStats, mtimeMs };
      }
    );

    for (const { cd, childStats, mtimeMs } of folderStatsWithMtime) {
      if (childStats.hasUserCreatedProject) {
        hasUserCreatedProject = true;
      }
      if (childStats.totalValidFiles > 0 || childStats.hasUserCreatedProject) {
        validSubfolderCount++;
        totalValidFiles += childStats.totalValidFiles;
        validFolders.push({
          name: cd.name,
          fullPath: cd.fullPath,
          relativePath: cd.relativePath,
          parentDir: dirPath,
          relativeParentDir: cd.relativeParentDir,
          mtimeMs,
          directFileCount: childStats.directValidFiles,
          directSubfolderCount: childStats.validSubfolderCount,
          totalFileCount: childStats.totalValidFiles,
          isUserCreated: childStats.totalValidFiles === 0 && childStats.hasUserCreatedProject,
        });
      } else {
        tentativeUserFolders.push({
          name: cd.name,
          fullPath: cd.fullPath,
          relativePath: cd.relativePath,
          parentDir: dirPath,
          relativeParentDir: cd.relativeParentDir,
          mtimeMs,
          directFileCount: 0,
          directSubfolderCount: childStats.validSubfolderCount,
          totalFileCount: 0,
          isUserCreated: true,
        });
      }
    }

    if (totalValidFiles > 0 || hasUserCreatedProject || nextInsideProject) {
      for (const uf of tentativeUserFolders) {
        validSubfolderCount++;
        validFolders.push(uf);
      }
    }

    return { directValidFiles, validSubfolderCount, totalValidFiles, hasUserCreatedProject };
  }

  await walkDir(resolvedRoot, true, []);
  emitProgress(path.basename(resolvedRoot), true);

  return {
    rootDir: resolvedRoot,
    rootName: path.basename(resolvedRoot) || resolvedRoot,
    scannedAt: Date.now(),
    files: validFiles,
    unmatchedFiles,
    folders: validFolders,
    userCreatedProjects: existingUserCreatedProjects,
    totalScannedFiles,
    ignoredFileCount,
  };
}

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  CanvaLinksRecord,
  CreateFolderResult,
  CreateProjectPreviewResult,
  CreateProjectRequest,
  CreateProjectResult,
  CreateTemplateFoldersResult,
  DuplicateBumpResult,
  OrganizeMoveItem,
  OrganizeResult,
  RenameFileItemRequest,
  RenameFileItemResult,
  ResolvedHierarchyLevel,
  SaveCanvaLinksRequest,
  UndoOrganizeResult,
  UploadFilesRequest,
  UploadFilesResult,
} from '../src/shared/types';
import {
  buildCreativeFilename,
  extractExtension,
  formatDateToday,
  formatStandardDateFolder,
  formatStandardMonthFolder,
  formatStandardYearFolder,
  isMockupFilename,
  matchesDateFolder,
  matchesMonthFolder,
  matchesYearFolder,
  parseCreativeFilename,
  parseDateString,
  sanitizeFolderName,
} from '../src/shared/parser';
import { shouldIgnoreEntry } from './scanner';

async function pathExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function safeMoveFile(src: string, dest: string): Promise<void> {
  try {
    await fs.rename(src, dest);
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'EXDEV') {
      await fs.copyFile(src, dest);
      await fs.unlink(src);
    } else {
      throw err;
    }
  }
}

async function resolveNonCollidingPath(
  targetDir: string,
  filename: string
): Promise<{ targetPath: string; targetName: string; wasCollision: boolean }> {
  const initialPath = path.join(targetDir, filename);
  if (!(await pathExists(initialPath))) {
    return { targetPath: initialPath, targetName: filename, wasCollision: false };
  }

  const ext = path.extname(filename);
  const stem = filename.slice(0, filename.length - ext.length);
  let counter = 1;
  while (counter < 10000) {
    const candidateName = `${stem}_${counter}${ext}`;
    const candidatePath = path.join(targetDir, candidateName);
    if (!(await pathExists(candidatePath))) {
      return {
        targetPath: candidatePath,
        targetName: candidateName,
        wasCollision: true,
      };
    }
    counter++;
  }
  throw new Error(`Could not resolve unique filename for ${filename}`);
}

export function assertWithinRoot(targetPath: string, rootDir: string | null): void {
  if (!rootDir) return;
  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(targetPath);
  const rootCmp = process.platform === 'win32' ? resolvedRoot.toLowerCase() : resolvedRoot;
  const targetCmp = process.platform === 'win32' ? resolvedTarget.toLowerCase() : resolvedTarget;
  if (targetCmp !== rootCmp && !targetCmp.startsWith(rootCmp + path.sep)) {
    throw new Error('Operation blocked: path is outside the active workspace directory.');
  }
}

export async function createPhysicalFolder(
  parentDir: string,
  folderName: string
): Promise<CreateFolderResult> {
  const cleanName = sanitizeFolderName(folderName);
  if (!cleanName || cleanName === '.' || cleanName === '..') {
    throw new Error('Please enter a valid folder name.');
  }
  if (cleanName.includes('/') || cleanName.includes('\\')) {
    throw new Error('Folder name cannot contain path separators.');
  }

  const resolvedParent = path.resolve(parentDir);
  await fs.mkdir(resolvedParent, { recursive: true });

  const fullPath = path.join(resolvedParent, cleanName);
  const existed = await pathExists(fullPath);
  if (!existed) {
    await fs.mkdir(fullPath, { recursive: true });
  }

  return {
    fullPath,
    name: cleanName,
    alreadyExisted: existed,
  };
}

export async function createTemplateFolders(
  parentDir: string,
  folderNames: string[]
): Promise<CreateTemplateFoldersResult> {
  const resolvedParent = path.resolve(parentDir);
  await fs.mkdir(resolvedParent, { recursive: true });

  const created: string[] = [];
  const existed: string[] = [];

  for (const rawName of folderNames) {
    const clean = sanitizeFolderName(rawName);
    if (!clean || clean === '.' || clean === '..') continue;
    const target = path.join(resolvedParent, clean);
    if (await pathExists(target)) {
      existed.push(clean);
    } else {
      await fs.mkdir(target, { recursive: true });
      created.push(clean);
    }
  }

  return {
    directory: resolvedParent,
    created,
    existed,
  };
}

export async function duplicateAndBumpFile(
  filePath: string,
  bumpType: 'revision' | 'version',
  now: Date = new Date()
): Promise<DuplicateBumpResult> {
  const resolvedSource = path.resolve(filePath);
  const dir = path.dirname(resolvedSource);
  const basename = path.basename(resolvedSource);
  const parsed = parseCreativeFilename(basename);

  if (!parsed) {
    throw new Error(
      'This file does not follow the structured naming pattern yet. Use the Naming Assistant to rename it first.'
    );
  }

  const todayStr = formatDateToday(now);
  const baseVersion = parsed.version ?? 1;
  const baseRevision = parsed.revision ?? 0;

  let nextVersion = bumpType === 'version' ? (parsed.version ?? 0) + 1 : baseVersion;
  let nextRevision = bumpType === 'version' ? 1 : baseRevision + 1;

  // Keep bumping until target file does not exist (never overwrite!)
  let candidateName = '';
  let candidatePath = '';
  let attempts = 0;

  while (attempts < 1000) {
    candidateName = buildCreativeFilename({
      clientName: parsed.clientName,
      projectName: parsed.projectName,
      dimensions: parsed.dimensions,
      designerCode: parsed.designerCode,
      dateStr: todayStr,
      version: nextVersion,
      revision: nextRevision,
      extension: parsed.extension,
    });
    candidatePath = path.join(dir, candidateName);
    if (!(await pathExists(candidatePath))) {
      break;
    }
    if (bumpType === 'version') {
      nextVersion++;
    } else {
      nextRevision++;
    }
    attempts++;
  }

  await fs.copyFile(resolvedSource, candidatePath);

  return {
    sourcePath: resolvedSource,
    newPath: candidatePath,
    newName: candidateName,
    version: nextVersion,
    revision: nextRevision,
    dateStr: todayStr,
  };
}

export async function renameFilesWithAssistant(
  items: RenameFileItemRequest[]
): Promise<RenameFileItemResult[]> {
  const results: RenameFileItemResult[] = [];

  for (const item of items) {
    const resolvedSource = path.resolve(item.sourcePath);
    const resolvedTargetDir = path.resolve(item.targetDir);
    await fs.mkdir(resolvedTargetDir, { recursive: true });

    const originalName = path.basename(resolvedSource);
    const ext = extractExtension(originalName);
    if (!ext) {
      throw new Error(`File "${originalName}" has no extension.`);
    }

    let version = item.version !== null ? Math.max(1, Math.floor(item.version)) : null;
    let revision = item.revision !== null ? Math.max(1, Math.floor(item.revision)) : null;

    // Build target filename, incrementing revision if a DIFFERENT file already occupies that exact name
    let targetName = '';
    let targetPath = '';
    let attempts = 0;

    while (attempts < 500) {
      targetName = buildCreativeFilename({
        clientName: item.clientName,
        projectName: item.projectName,
        dimensions: item.dimensions ?? null,
        designerCode: item.designerCode,
        dateStr: item.dateStr,
        version,
        revision,
        additionalText: item.additionalText ?? null,
        extension: ext,
      });
      targetPath = path.join(resolvedTargetDir, targetName);

      const isSameFile =
        process.platform === 'win32'
          ? resolvedSource.toLowerCase() === targetPath.toLowerCase()
          : resolvedSource === targetPath;

      if (isSameFile || !(await pathExists(targetPath))) {
        break;
      }
      revision = (revision ?? 0) + 1;
      attempts++;
    }

    const isSameExactPath = resolvedSource === targetPath;
    if (!isSameExactPath) {
      if (item.mode === 'copy') {
        await fs.copyFile(resolvedSource, targetPath);
      } else {
        await safeMoveFile(resolvedSource, targetPath);
      }
    }

    results.push({
      sourcePath: resolvedSource,
      newPath: targetPath,
      newName: targetName,
    });
  }

  return results;
}

/**
 * One-click "Organize by File Type"
 * - Inspects ONLY loose files directly in `directory` (never touches existing subfolders).
 * - Creates uppercase extension folders (`JPG`, `PNG`, `AI`, `PSD`, etc.) if not already present.
 * - Moves all matching files with collision protection (_1, _2, ...) so nothing is ever overwritten.
 * - Tracks exact moves and newly created folders for One-Click Undo.
 */
export async function organizeDirectoryByFileType(directory: string): Promise<OrganizeResult> {
  const resolvedDir = path.resolve(directory);
  const entries = await fs.readdir(resolvedDir, { withFileTypes: true });

  const looseFiles = entries.filter(
    (e) => e.isFile() && !e.isSymbolicLink() && !shouldIgnoreEntry(e.name, false)
  );

  const moves: OrganizeMoveItem[] = [];
  const createdFolders: string[] = [];
  const createdFolderSet = new Set<string>();
  const folderCounts: Record<string, number> = {};
  let collisionCount = 0;
  let skippedCount = 0;

  for (const entry of looseFiles) {
    const ext = extractExtension(entry.name);
    if (!ext) {
      skippedCount++;
      continue;
    }

    const extUpper = ext.toUpperCase();
    const extFolderName = isMockupFilename(entry.name)
      ? 'Mockups'
      : extUpper === 'ZIP'
      ? 'Packages'
      : extUpper;
    const extFolderPath = path.join(resolvedDir, extFolderName);

    if (!createdFolderSet.has(extFolderName)) {
      const exists = await pathExists(extFolderPath);
      if (!exists) {
        await fs.mkdir(extFolderPath, { recursive: true });
        createdFolders.push(extFolderPath);
      }
      createdFolderSet.add(extFolderName);
    }

    const sourcePath = path.join(resolvedDir, entry.name);
    const { targetPath, wasCollision } = await resolveNonCollidingPath(extFolderPath, entry.name);

    await safeMoveFile(sourcePath, targetPath);

    if (wasCollision) {
      collisionCount++;
    }

    moves.push({
      from: sourcePath,
      to: targetPath,
      extension: extFolderName,
      wasCollisionRenamed: wasCollision,
    });

    folderCounts[extFolderName] = (folderCounts[extFolderName] ?? 0) + 1;
  }

  return {
    id: crypto.randomUUID(),
    directory: resolvedDir,
    moves,
    createdFolders,
    folderCounts,
    collisionCount,
    skippedCount,
  };
}

/**
 * Reverses an `organizeDirectoryByFileType` operation:
 * - Restores moved files back to their original paths (collision-safe if something new took the slot).
 * - Removes ONLY folders that were newly created by the organize operation AND are now completely empty.
 */
export async function undoOrganizeOperation(
  operation: OrganizeResult
): Promise<UndoOrganizeResult> {
  let restoredCount = 0;
  let skippedCount = 0;

  // Restore in reverse order
  for (let i = operation.moves.length - 1; i >= 0; i--) {
    const move = operation.moves[i];
    if (!(await pathExists(move.to))) {
      skippedCount++;
      continue;
    }

    const destDir = path.dirname(move.from);
    const originalName = path.basename(move.from);
    await fs.mkdir(destDir, { recursive: true });

    const { targetPath } = await resolveNonCollidingPath(destDir, originalName);
    await safeMoveFile(move.to, targetPath);
    restoredCount++;
  }

  // Clean up newly created folders only if empty
  const removedFolders: string[] = [];
  for (const folderPath of operation.createdFolders) {
    try {
      const remaining = await fs.readdir(folderPath);
      if (remaining.length === 0) {
        await fs.rmdir(folderPath);
        removedFolders.push(folderPath);
      }
    } catch {
      // Folder may already be deleted or non-empty; leave safely untouched
    }
  }

  return {
    restoredCount,
    removedFolders,
    skippedCount,
  };
}

async function listImmediateSubdirs(dirPath: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    return entries
      .filter((e) => e.isDirectory() && !e.isSymbolicLink() && !shouldIgnoreEntry(e.name, true))
      .map((e) => e.name)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
  } catch {
    return [];
  }
}

function findBestMatchingSubdir(
  existingSubdirs: string[],
  predicate: (name: string) => boolean,
  preferredStandardName: string
): string | null {
  const matches = existingSubdirs.filter(predicate);
  if (matches.length === 0) return null;
  const exactPreferred = matches.find(
    (m) => m.toLowerCase() === preferredStandardName.toLowerCase()
  );
  return exactPreferred ?? matches[0];
}

function parseTargetDateParts(dateStr?: string): {
  year: number;
  monthIdx: number;
  day: number;
  normalizedDateStr: string;
} {
  if (dateStr && dateStr.trim()) {
    const trimmed = dateStr.trim();
    // Support YYYY-MM-DD as well as DD-Mmm-YYYY / compact formats
    const iso = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (iso) {
      const year = Number.parseInt(iso[1], 10);
      const monthIdx = Number.parseInt(iso[2], 10) - 1;
      const day = Number.parseInt(iso[3], 10);
      const dt = new Date(year, monthIdx, day);
      if (
        dt.getFullYear() === year &&
        dt.getMonth() === monthIdx &&
        dt.getDate() === day
      ) {
        return {
          year,
          monthIdx,
          day,
          normalizedDateStr: formatDateToday(dt),
        };
      }
    }
    const parsed = parseDateString(trimmed);
    if (parsed) {
      const dt = new Date(parsed.timestamp);
      return {
        year: dt.getUTCFullYear(),
        monthIdx: dt.getUTCMonth(),
        day: dt.getUTCDate(),
        normalizedDateStr: parsed.normalized,
      };
    }
  }
  const now = new Date();
  return {
    year: now.getFullYear(),
    monthIdx: now.getMonth(),
    day: now.getDate(),
    normalizedDateStr: formatDateToday(now),
  };
}

function normalizeFolderCompareName(name: string): string {
  return name.trim().replace(/[-_]+$/, '').trim().toLowerCase();
}

/**
 * Resolves the `[Year] / [Month] / [Date] / [Client] / [Project]` path for a new project
 * by scanning existing folders on disk with fuzzy Year/Month/Date matching so shorthand
 * or variant existing folders (`mar2026`, `Mar-26`, `Sept-2026`, `11-Dec`, `12apr2026`,
 * `1sept26`, etc.) are reused instead of duplicated.
 *
 * Also recognizes if `rootDir` itself is already the target Year, Month, or Date folder
 * (e.g., workspace root is `K:\2026`) so duplicate levels like `2026\2026` are never created.
 */
export async function resolveProjectHierarchyPath(
  request: CreateProjectRequest
): Promise<CreateProjectPreviewResult> {
  const resolvedRoot = path.resolve(request.rootDir);
  const cleanClient = sanitizeFolderName(request.clientName);
  const cleanProject = sanitizeFolderName(request.projectName);
  const { year, monthIdx, day, normalizedDateStr } = parseTargetDateParts(request.dateStr);

  const stdYear = formatStandardYearFolder(year);
  const stdMonth = formatStandardMonthFolder(year, monthIdx);
  const stdDate = formatStandardDateFolder(year, monthIdx, day);

  const rootBase = path.basename(resolvedRoot);
  const rootIsDate = matchesDateFolder(rootBase, year, monthIdx, day);
  const rootIsMonth = !rootIsDate && matchesMonthFolder(rootBase, year, monthIdx);
  const rootIsYear = !rootIsDate && !rootIsMonth && matchesYearFolder(rootBase, year);

  const levels: ResolvedHierarchyLevel[] = [];
  let cursorDir = resolvedRoot;
  let cursorExists = await pathExists(resolvedRoot);

  // 1. Year level
  if (!rootIsDate && !rootIsMonth) {
    if (rootIsYear) {
      levels.push({
        level: 'year',
        name: rootBase,
        fullPath: resolvedRoot,
        reused: true,
      });
    } else {
      const subdirs = cursorExists ? await listImmediateSubdirs(cursorDir) : [];
      const matchedYear = findBestMatchingSubdir(
        subdirs,
        (name) => matchesYearFolder(name, year),
        stdYear
      );
      const yearName = matchedYear ?? stdYear;
      const yearPath = path.join(cursorDir, yearName);
      levels.push({
        level: 'year',
        name: yearName,
        fullPath: yearPath,
        reused: matchedYear !== null,
      });
      cursorDir = yearPath;
      cursorExists = matchedYear !== null;
    }
  }

  // 2. Month level
  if (!rootIsDate) {
    if (rootIsMonth) {
      levels.push({
        level: 'month',
        name: rootBase,
        fullPath: resolvedRoot,
        reused: true,
      });
    } else {
      const subdirs = cursorExists ? await listImmediateSubdirs(cursorDir) : [];
      const matchedMonth = findBestMatchingSubdir(
        subdirs,
        (name) => matchesMonthFolder(name, year, monthIdx),
        stdMonth
      );
      const monthName = matchedMonth ?? stdMonth;
      const monthPath = path.join(cursorDir, monthName);
      levels.push({
        level: 'month',
        name: monthName,
        fullPath: monthPath,
        reused: matchedMonth !== null,
      });
      cursorDir = monthPath;
      cursorExists = matchedMonth !== null;
    }
  }

  // 3. Date level
  if (rootIsDate) {
    levels.push({
      level: 'date',
      name: rootBase,
      fullPath: resolvedRoot,
      reused: true,
    });
  } else {
    const subdirs = cursorExists ? await listImmediateSubdirs(cursorDir) : [];
    const matchedDate = findBestMatchingSubdir(
      subdirs,
      (name) => matchesDateFolder(name, year, monthIdx, day),
      stdDate
    );
    const dateName = matchedDate ?? stdDate;
    const datePath = path.join(cursorDir, dateName);
    levels.push({
      level: 'date',
      name: dateName,
      fullPath: datePath,
      reused: matchedDate !== null,
    });
    cursorDir = datePath;
    cursorExists = matchedDate !== null;
  }

  // 4. Client level
  const clientDisplayName = cleanClient || '{Client}';
  if (cleanClient) {
    const subdirs = cursorExists ? await listImmediateSubdirs(cursorDir) : [];
    const targetClientKey = normalizeFolderCompareName(cleanClient);
    const matchedClient = findBestMatchingSubdir(
      subdirs,
      (name) => normalizeFolderCompareName(name) === targetClientKey,
      cleanClient
    );
    const clientName = matchedClient ?? cleanClient;
    const clientPath = path.join(cursorDir, clientName);
    levels.push({
      level: 'client',
      name: clientName,
      fullPath: clientPath,
      reused: matchedClient !== null,
    });
    cursorDir = clientPath;
    cursorExists = matchedClient !== null;
  } else {
    const clientPath = path.join(cursorDir, clientDisplayName);
    levels.push({
      level: 'client',
      name: clientDisplayName,
      fullPath: clientPath,
      reused: false,
    });
    cursorDir = clientPath;
    cursorExists = false;
  }

  // 5. Project level
  const projectDisplayName = cleanProject || '{Project}';
  let alreadyExisted = false;
  if (cleanProject) {
    const subdirs = cursorExists ? await listImmediateSubdirs(cursorDir) : [];
    const targetProjectKey = normalizeFolderCompareName(cleanProject);
    const matchedProject = findBestMatchingSubdir(
      subdirs,
      (name) => normalizeFolderCompareName(name) === targetProjectKey,
      cleanProject
    );
    const projectName = matchedProject ?? cleanProject;
    const projectPath = path.join(cursorDir, projectName);
    alreadyExisted = matchedProject !== null;
    levels.push({
      level: 'project',
      name: projectName,
      fullPath: projectPath,
      reused: alreadyExisted,
    });
    cursorDir = projectPath;
  } else {
    const projectPath = path.join(cursorDir, projectDisplayName);
    levels.push({
      level: 'project',
      name: projectDisplayName,
      fullPath: projectPath,
      reused: false,
    });
    cursorDir = projectPath;
  }

  return {
    dateStr: normalizedDateStr,
    levels,
    projectPath: cursorDir,
    alreadyExisted,
  };
}

/**
 * Creates a new project inside `[Year] / [Month] / [Date] / [Client] / [Project]`,
 * reusing any existing fuzzy-matched Year, Month, Date, and Client folders, and
 * optionally creating custom subfolders inside the new Project folder.
 */
export async function createProjectHierarchy(
  request: CreateProjectRequest
): Promise<CreateProjectResult> {
  const cleanClient = sanitizeFolderName(request.clientName);
  const cleanProject = sanitizeFolderName(request.projectName);
  if (!cleanClient) {
    throw new Error('Client name is required.');
  }
  if (!cleanProject) {
    throw new Error('Project name is required.');
  }

  const resolved = await resolveProjectHierarchyPath({
    ...request,
    clientName: cleanClient,
    projectName: cleanProject,
  });

  const createdPaths: string[] = [];
  for (const lvl of resolved.levels) {
    if (!lvl.reused) {
      await fs.mkdir(lvl.fullPath, { recursive: true });
      createdPaths.push(lvl.fullPath);
    }
  }

  // Optionally create custom subfolders inside the project directory
  const customSubfoldersCreated: string[] = [];
  const seenSubs = new Set<string>();
  for (const rawSub of request.customSubfolders ?? []) {
    const cleanSub = sanitizeFolderName(rawSub);
    if (!cleanSub) continue;
    const key = cleanSub.toLowerCase();
    if (seenSubs.has(key)) continue;
    seenSubs.add(key);

    const subPath = path.join(resolved.projectPath, cleanSub);
    if (!(await pathExists(subPath))) {
      await fs.mkdir(subPath, { recursive: true });
      customSubfoldersCreated.push(cleanSub);
      createdPaths.push(subPath);
    }
  }

  const clientLevel = resolved.levels.find((l) => l.level === 'client');
  const projectLevel = resolved.levels.find((l) => l.level === 'project');

  return {
    clientName: clientLevel?.name ?? cleanClient,
    projectName: projectLevel?.name ?? cleanProject,
    dateStr: resolved.dateStr,
    projectPath: resolved.projectPath,
    levels: resolved.levels,
    createdPaths,
    customSubfoldersCreated,
    alreadyExisted: resolved.alreadyExisted,
  };
}

async function resolveBumpedUploadPath(
  targetDir: string,
  filename: string,
  targetDateStr?: string
): Promise<string> {
  const parsed = parseCreativeFilename(filename);
  const dateStr = targetDateStr || formatDateToday();

  if (parsed) {
    let nextVersion = (parsed.version ?? 1) + 1;
    for (let i = 0; i < 500; i++) {
      const candidateName = buildCreativeFilename({
        clientName: parsed.clientName,
        projectName: parsed.projectName,
        dimensions: parsed.dimensions,
        designerCode: parsed.designerCode,
        dateStr,
        version: nextVersion,
        revision: parsed.revision,
        extension: parsed.extension,
      });
      const candidatePath = path.join(targetDir, candidateName);
      if (!(await pathExists(candidatePath))) {
        return candidatePath;
      }
      nextVersion++;
    }
  }

  const ext = path.extname(filename);
  const stem = filename.slice(0, filename.length - ext.length);
  let ver = 2;
  while (ver < 1000) {
    const candidate = path.join(targetDir, `${stem}_V${ver}${ext}`);
    if (!(await pathExists(candidate))) {
      return candidate;
    }
    ver++;
  }
  const { targetPath } = await resolveNonCollidingPath(targetDir, filename);
  return targetPath;
}

/**
 * Copies external files into a target project (creating the `[Year]/[Month]/[Date]/[Client]/[Project]`
 * hierarchy if needed, plus an optional subfolder) with duplicate conflict handling.
 */
export async function uploadFilesToProject(
  request: UploadFilesRequest
): Promise<UploadFilesResult> {
  const resolvedRoot = path.resolve(request.rootDir);
  const createdPaths: string[] = [];

  let projectPath = '';
  let finalClientName = sanitizeFolderName(request.clientName);
  let finalProjectName = sanitizeFolderName(request.projectName);
  let finalDateStr = request.dateStr || formatDateToday();

  if (request.targetProjectDir && (await pathExists(request.targetProjectDir))) {
    assertWithinRoot(request.targetProjectDir, resolvedRoot);
    projectPath = path.resolve(request.targetProjectDir);
  } else {
    const projectRes = await createProjectHierarchy({
      rootDir: resolvedRoot,
      clientName: finalClientName,
      projectName: finalProjectName,
      dateStr: request.dateStr,
    });
    projectPath = projectRes.projectPath;
    finalClientName = projectRes.clientName;
    finalProjectName = projectRes.projectName;
    finalDateStr = projectRes.dateStr;
    createdPaths.push(...projectRes.createdPaths);
  }

  let targetDir = projectPath;
  if (request.subfolderName && request.subfolderName.trim()) {
    const subSegments = request.subfolderName
      .split(/[\\/]+/)
      .map((s) => sanitizeFolderName(s))
      .filter((s) => s.length > 0 && s !== '.' && s !== '..');
    if (subSegments.length > 0) {
      targetDir = path.join(projectPath, ...subSegments);
      assertWithinRoot(targetDir, projectPath);
      if (!(await pathExists(targetDir))) {
        await fs.mkdir(targetDir, { recursive: true });
        createdPaths.push(targetDir);
      }
    }
  }

  let uploadedCount = 0;
  let skippedCount = 0;

  for (const rawSource of request.sourcePaths) {
    const resolvedSource = path.resolve(rawSource);
    try {
      const stat = await fs.stat(resolvedSource);
      if (!stat.isFile()) {
        skippedCount++;
        continue;
      }
    } catch {
      skippedCount++;
      continue;
    }

    const originalFileName = path.basename(resolvedSource);
    let fileName = originalFileName;
    if (request.applyStandardNaming) {
      const ext = extractExtension(originalFileName);
      if (ext) {
        const rev =
          request.applyStandardNaming.revision !== null
            ? request.applyStandardNaming.revision + uploadedCount
            : null;
        fileName = buildCreativeFilename({
          clientName: finalClientName,
          projectName: finalProjectName,
          dimensions: request.applyStandardNaming.dimensions ?? null,
          designerCode: request.applyStandardNaming.designerCode || 'LM',
          dateStr: finalDateStr,
          version: request.applyStandardNaming.version,
          revision: rev,
          extension: ext,
        });
      }
    }

    const directTargetPath = path.join(targetDir, fileName);
    let finalTargetPath: string;

    if (request.conflictAction === 'overwrite') {
      finalTargetPath = directTargetPath;
    } else if (request.conflictAction === 'bump' && (await pathExists(directTargetPath))) {
      finalTargetPath = await resolveBumpedUploadPath(targetDir, fileName, request.dateStr);
    } else {
      const nonColliding = await resolveNonCollidingPath(targetDir, fileName);
      finalTargetPath = nonColliding.targetPath;
    }

    assertWithinRoot(finalTargetPath, targetDir);
    await fs.copyFile(resolvedSource, finalTargetPath);
    uploadedCount++;
  }

  const projectId = `${finalClientName.toLowerCase()}::${finalProjectName.toLowerCase()}`;

  return {
    clientName: finalClientName,
    projectName: finalProjectName,
    projectId,
    dateStr: finalDateStr,
    projectPath,
    targetDir,
    uploadedCount,
    skippedCount,
    isCanva: Boolean(request.isCanva),
    createdPaths,
  };
}

const CANVA_LINKS_FILENAME = 'canva-links.txt';

export async function readCanvaLinks(projectDir: string): Promise<CanvaLinksRecord | null> {
  const resolvedDir = path.resolve(projectDir);
  const filePath = path.join(resolvedDir, CANVA_LINKS_FILENAME);
  if (!(await pathExists(filePath))) return null;

  const raw = await fs.readFile(filePath, 'utf8');
  let originalLink = '';
  let backupLink = '';
  let updatedAt: string | undefined;

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (/^Original Canva Link:/i.test(trimmed)) {
      originalLink = trimmed.replace(/^Original Canva Link:/i, '').trim();
    } else if (/^Backup Canva Link:/i.test(trimmed)) {
      backupLink = trimmed.replace(/^Backup Canva Link:/i, '').trim();
    } else if (/^Updated:/i.test(trimmed)) {
      updatedAt = trimmed.replace(/^Updated:/i, '').trim();
    }
  }

  return {
    projectDir: resolvedDir,
    originalLink,
    backupLink,
    updatedAt,
  };
}

export async function saveCanvaLinks(
  request: SaveCanvaLinksRequest
): Promise<CanvaLinksRecord> {
  const resolvedDir = path.resolve(request.projectDir);
  await fs.mkdir(resolvedDir, { recursive: true });
  const filePath = path.join(resolvedDir, CANVA_LINKS_FILENAME);

  const originalLink = request.originalLink.trim();
  const backupLink = request.backupLink.trim();
  const updatedAt = formatDateToday();

  const content = [
    `Original Canva Link: ${originalLink}`,
    `Backup Canva Link: ${backupLink}`,
    `Updated: ${updatedAt}`,
    '',
  ].join('\n');

  await fs.writeFile(filePath, content, 'utf8');

  return {
    projectDir: resolvedDir,
    originalLink,
    backupLink,
    updatedAt,
  };
}

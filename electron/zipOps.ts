import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import {
  ExtractZipRequest,
  ExtractZipResult,
  ZipAnalysisResult,
} from '../src/shared/types';
import {
  CANVA_DESIGNS_CLIENT,
  buildCreativeFilename,
  extractExtension,
  extractFolderContext,
  formatDateToday,
  isCanvaFolderName,
  isSupportedExtension,
  parseCreativeFilename,
  parseDateString,
  parseProjectFolderPrefix,
  sanitizeFolderName,
} from '../src/shared/parser';
import { assertWithinRoot, createProjectHierarchy } from './fileOps';

export interface ZipEntryInfo {
  /** Normalized POSIX-style path inside the archive (forward slashes, no leading slash) */
  entryPath: string;
  isDirectory: boolean;
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

const IGNORED_NAMES = new Set(['.ds_store', 'thumbs.db', 'desktop.ini']);

function isIgnoredZipEntry(entryPath: string): boolean {
  const parts = entryPath.split('/').filter(Boolean);
  if (parts.length === 0) return true;
  for (const part of parts) {
    if (part === '__MACOSX' || part.startsWith('._')) return true;
  }
  const base = parts[parts.length - 1].toLowerCase();
  return IGNORED_NAMES.has(base);
}

/**
 * Parses the End of Central Directory (EOCD) and Central Directory entries from a ZIP buffer.
 * Supports standard ZIP archives (Store method 0 and Deflate method 8), including ZIPs with
 * data descriptors (streaming ZIPs from Canva, macOS Finder, Google Drive, etc.).
 */
export function parseZipCentralDirectory(buf: Buffer): ZipEntryInfo[] {
  // Locate End of Central Directory record (signature 0x06054b50) scanning backwards from end
  const minEocdSize = 22;
  if (buf.length < minEocdSize) {
    throw new Error('File is too small to be a valid ZIP archive.');
  }

  const maxSearchStart = Math.max(0, buf.length - 65535 - minEocdSize);
  let eocdOffset = -1;
  for (let i = buf.length - minEocdSize; i >= maxSearchStart; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset < 0) {
    throw new Error('Invalid or corrupted ZIP archive (missing End of Central Directory).');
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdSize = buf.readUInt32LE(eocdOffset + 12);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);

  if (cdOffset + cdSize > buf.length) {
    throw new Error('ZIP Central Directory extends past end of file.');
  }

  const entries: ZipEntryInfo[] = [];
  let offset = cdOffset;

  for (let i = 0; i < totalEntries; i++) {
    if (offset + 46 > buf.length) break;
    const sig = buf.readUInt32LE(offset);
    if (sig !== 0x02014b50) break;

    const compressionMethod = buf.readUInt16LE(offset + 10);
    const compressedSize = buf.readUInt32LE(offset + 20);
    const uncompressedSize = buf.readUInt32LE(offset + 24);
    const fileNameLen = buf.readUInt16LE(offset + 28);
    const extraLen = buf.readUInt16LE(offset + 30);
    const commentLen = buf.readUInt16LE(offset + 32);
    const localHeaderOffset = buf.readUInt32LE(offset + 42);

    const nameStart = offset + 46;
    const rawName = buf.toString('utf8', nameStart, nameStart + fileNameLen);
    const normalized = rawName.replace(/\\/g, '/').replace(/^\/+/, '');
    const isDirectory = normalized.endsWith('/') || normalized.length === 0;

    if (normalized.length > 0) {
      entries.push({
        entryPath: isDirectory ? normalized.replace(/\/+$/, '') : normalized,
        isDirectory,
        compressionMethod,
        compressedSize,
        uncompressedSize,
        localHeaderOffset,
      });
    }

    offset = nameStart + fileNameLen + extraLen + commentLen;
  }

  return entries;
}

function readZipEntryData(buf: Buffer, entry: ZipEntryInfo): Buffer {
  const lhOffset = entry.localHeaderOffset;
  if (lhOffset + 30 > buf.length || buf.readUInt32LE(lhOffset) !== 0x04034b50) {
    throw new Error(`Invalid local file header for "${entry.entryPath}".`);
  }
  const nameLen = buf.readUInt16LE(lhOffset + 26);
  const extraLen = buf.readUInt16LE(lhOffset + 28);
  const dataStart = lhOffset + 30 + nameLen + extraLen;
  const dataEnd = dataStart + entry.compressedSize;
  if (dataEnd > buf.length) {
    throw new Error(`Compressed data out of bounds for "${entry.entryPath}".`);
  }

  const payload = buf.subarray(dataStart, dataEnd);
  if (entry.compressionMethod === 0) {
    return Buffer.from(payload);
  }
  if (entry.compressionMethod === 8) {
    return zlib.inflateRawSync(payload);
  }
  throw new Error(
    `Unsupported ZIP compression method (${entry.compressionMethod}) for "${entry.entryPath}".`
  );
}

function normClientKey(value: string): string {
  return value.trim().toLowerCase().replace(/[\s_-]+/g, '');
}

function matchExistingClient(candidate: string, existingClients: string[]): string | null {
  const clean = candidate.trim();
  if (!clean) return null;
  const targetKey = normClientKey(clean);
  if (!targetKey) return null;

  // 1. Exact normalized match
  for (const existing of existingClients) {
    if (normClientKey(existing) === targetKey) {
      return existing;
    }
  }

  // 2. Prefix/substring match for closely related names (min 4 chars to avoid false positives)
  if (targetKey.length >= 4) {
    for (const existing of existingClients) {
      const existingKey = normClientKey(existing);
      if (
        existingKey.length >= 4 &&
        (existingKey.startsWith(targetKey) || targetKey.startsWith(existingKey))
      ) {
        return existing;
      }
    }
  }

  return null;
}

function pickMostFrequent(counts: Map<string, { value: string; count: number }>): string {
  let best = '';
  let bestCount = 0;
  for (const item of counts.values()) {
    if (item.count > bestCount) {
      bestCount = item.count;
      best = item.value;
    }
  }
  return best;
}

const CANVA_PAGE_FILE_REGEX = /^(?:page[-_\s]*\d+|\d+)$/i;
const LEADING_VER_REV_PREFIX_REGEX = /^(?:r|rev|revision|v|ver|version|page|pg)\s*\d+[-_\s]+/i;

function stripLeadingVersionPrefix(name: string): string {
  let current = name.trim();
  while (LEADING_VER_REV_PREFIX_REGEX.test(current)) {
    current = current.replace(LEADING_VER_REV_PREFIX_REGEX, '').trim();
  }
  return current;
}

const TRAILING_REV_RE = /[-_]R\d+(?:[-_]\d+)?$/i;
const TRAILING_VER_RE = /[-_]V\d+(?:[-_]\d+)?$/i;
const TRAILING_DATE_RE = /[-_](\d{1,2})[-_]?([A-Za-z]{3,9})[-_]?(\d{4}|\d{2})$/;
const TRAILING_DIM_RE = /[-_]\d+(?:\.\d+)?\s*[xX×]\s*\d+(?:\.\d+)?\s*(?:px|in|ft)?$/i;

function stripTrailingArchiveMetadata(rawStem: string): {
  cleaned: string;
  dateStr: string | null;
  dateTimestamp: number;
} {
  let remaining = rawStem.trim();
  let dateStr: string | null = null;
  let dateTimestamp = 0;

  remaining = remaining.replace(TRAILING_REV_RE, '');
  remaining = remaining.replace(TRAILING_VER_RE, '');

  const dateMatch = remaining.match(TRAILING_DATE_RE);
  if (dateMatch) {
    const parsedDate = parseDateString(`${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}`);
    if (parsedDate) {
      dateStr = parsedDate.normalized;
      dateTimestamp = parsedDate.timestamp;
      remaining = remaining.slice(0, dateMatch.index);
      // Strip optional short designer code immediately before date (2-4 letters)
      remaining = remaining.replace(/[-_][A-Za-z]{2,4}$/, '');
    }
  }

  remaining = remaining.replace(TRAILING_DIM_RE, '');
  remaining = remaining.replace(/[-_]+$/, '').trim();

  return {
    cleaned: remaining || rawStem.trim(),
    dateStr,
    dateTimestamp,
  };
}

/**
 * Reads and analyzes a ZIP archive without extracting it, determining:
 * - Whether it looks like a Canva Project or General Project
 * - Detected client name (matched against existing workspace clients if available)
 * - Detected project name & date
 * - File counts, extensions, and sample filenames
 */
export async function analyzeZipArchive(
  zipPath: string,
  existingClients: string[] = []
): Promise<ZipAnalysisResult> {
  const resolvedZip = path.resolve(zipPath);
  const zipName = path.basename(resolvedZip);
  const zipStem = zipName.replace(/\.zip$/i, '').trim();

  const buf = await fs.readFile(resolvedZip);
  const allEntries = parseZipCentralDirectory(buf);
  const fileEntries = allEntries.filter((e) => !e.isDirectory && !isIgnoredZipEntry(e.entryPath));

  const extSet = new Set<string>();
  const sampleFiles: string[] = [];
  const fileNames: string[] = [];
  let supportedFiles = 0;
  let parsedFilesCount = 0;
  let canvaParsedCount = 0;
  let canvaFolderDetected = false;
  let canvaLinksDetected = false;
  let canvaPageStyleCount = 0;

  const clientVotes = new Map<string, { value: string; count: number }>();
  const projectVotes = new Map<string, { value: string; count: number }>();
  let latestDateStr = '';
  let latestDateTs = 0;

  const addVote = (map: Map<string, { value: string; count: number }>, raw: string, weight = 1) => {
    const clean = raw.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    const cur = map.get(key);
    if (cur) {
      cur.count += weight;
    } else {
      map.set(key, { value: clean, count: weight });
    }
  };

  for (const entry of fileEntries) {
    const parts = entry.entryPath.split('/').filter(Boolean);
    const fileName = parts[parts.length - 1];
    const ancestorFolders = parts.slice(0, -1);

    if (sampleFiles.length < 10) {
      sampleFiles.push(entry.entryPath);
    }
    fileNames.push(fileName);

    const ext = extractExtension(fileName);
    if (ext) {
      extSet.add(ext.toUpperCase());
      if (isSupportedExtension(ext)) {
        supportedFiles++;
      }
    }

    if (fileName.toLowerCase() === 'canva-links.txt') {
      canvaLinksDetected = true;
    }
    if (ancestorFolders.some((f) => isCanvaFolderName(f))) {
      canvaFolderDetected = true;
    }

    const stem = ext ? fileName.slice(0, -(ext.length + 1)) : fileName;
    if (CANVA_PAGE_FILE_REGEX.test(stem.trim())) {
      canvaPageStyleCount++;
    }

    const folderHint = extractFolderContext(ancestorFolders);
    const strippedFileName = stripLeadingVersionPrefix(fileName);
    const hadLeadingPrefix = strippedFileName !== fileName;
    const parsed =
      parseCreativeFilename(strippedFileName, folderHint) ??
      parseCreativeFilename(fileName, folderHint);

    if (parsed) {
      parsedFilesCount++;
      if (parsed.isCanva || hadLeadingPrefix) {
        canvaParsedCount++;
      }
      if (parsed.clientName && parsed.clientName.toLowerCase() !== CANVA_DESIGNS_CLIENT.toLowerCase()) {
        addVote(clientVotes, parsed.clientName, 2);
      }
      if (parsed.projectName) {
        addVote(projectVotes, parsed.projectName, 2);
      }
      if (parsed.dateTimestamp > latestDateTs) {
        latestDateTs = parsed.dateTimestamp;
        latestDateStr = parsed.dateStr;
      }
    } else if (folderHint) {
      if (
        folderHint.clientName &&
        folderHint.clientName.toLowerCase() !== CANVA_DESIGNS_CLIENT.toLowerCase()
      ) {
        addVote(clientVotes, folderHint.clientName, 1);
      }
      if (folderHint.projectName) {
        addVote(projectVotes, folderHint.projectName, 1);
      }
    }
  }

  // Also check ZIP filename itself for Client-Project prefix or Canva keyword
  const zipNameHasCanva = /\bcanva\b/i.test(zipStem);
  const strippedZipStem = stripLeadingVersionPrefix(zipStem);
  const parsedZip = parseCreativeFilename(`${strippedZipStem}.zip`);
  if (parsedZip) {
    if (parsedZip.clientName && parsedZip.clientName.toLowerCase() !== CANVA_DESIGNS_CLIENT.toLowerCase()) {
      addVote(clientVotes, parsedZip.clientName, 1);
    }
    if (parsedZip.projectName) {
      addVote(projectVotes, parsedZip.projectName, 1);
    }
  } else {
    const cleanedZipMeta = stripTrailingArchiveMetadata(strippedZipStem);
    if (cleanedZipMeta.dateStr && cleanedZipMeta.dateTimestamp > latestDateTs) {
      latestDateTs = cleanedZipMeta.dateTimestamp;
      latestDateStr = cleanedZipMeta.dateStr;
    }
    const zipPrefix = parseProjectFolderPrefix(cleanedZipMeta.cleaned);
    if (zipPrefix) {
      if (zipPrefix.clientName.toLowerCase() !== CANVA_DESIGNS_CLIENT.toLowerCase()) {
        addVote(clientVotes, zipPrefix.clientName, 1);
      }
      addVote(projectVotes, zipPrefix.projectName, 1);
    }
  }

  // Also check if any existing client name appears at the start of the zip filename
  let directZipClientMatch: string | null = null;
  for (const existing of existingClients) {
    const key = normClientKey(existing);
    if (key.length >= 3 && normClientKey(strippedZipStem).startsWith(key)) {
      directZipClientMatch = existing;
      break;
    }
  }

  // Determine Canva vs General
  const detectionReasons: string[] = [];
  if (zipNameHasCanva) {
    detectionReasons.push('ZIP filename references Canva');
  }
  if (canvaLinksDetected) {
    detectionReasons.push('Contains canva-links.txt');
  }
  if (canvaFolderDetected) {
    detectionReasons.push('Contains a Canva folder');
  }
  if (canvaParsedCount > 0) {
    detectionReasons.push(`${canvaParsedCount} file(s) match Canva naming`);
  }
  if (fileEntries.length >= 2 && canvaPageStyleCount >= Math.ceil(fileEntries.length * 0.6)) {
    detectionReasons.push('Numbered page exports (e.g. 1.png, Page 1)');
  }

  const detectedType: 'general' | 'canva' = detectionReasons.length > 0 ? 'canva' : 'general';
  if (detectedType === 'general') {
    if (parsedFilesCount > 0) {
      detectionReasons.push(`Matched ${parsedFilesCount} structured creative file(s)`);
    } else {
      detectionReasons.push('Standard project archive');
    }
  }

  // Resolve client name
  let detectedClientName = pickMostFrequent(clientVotes);
  let matchedExistingClient = detectedClientName
    ? matchExistingClient(detectedClientName, existingClients)
    : null;

  if (!matchedExistingClient && directZipClientMatch) {
    matchedExistingClient = directZipClientMatch;
    detectedClientName = directZipClientMatch;
  }

  if (matchedExistingClient) {
    detectedClientName = matchedExistingClient;
  } else if (!detectedClientName && detectedType === 'canva') {
    detectedClientName = CANVA_DESIGNS_CLIENT;
  }

  // Resolve project name
  let detectedProjectName = pickMostFrequent(projectVotes);
  if (!detectedProjectName) {
    const fallbackMeta = stripTrailingArchiveMetadata(strippedZipStem);
    detectedProjectName = sanitizeFolderName(fallbackMeta.cleaned) || sanitizeFolderName(zipStem) || 'Imported Project';
  }

  return {
    zipPath: resolvedZip,
    zipName,
    totalFiles: fileEntries.length,
    supportedFiles,
    parsedFilesCount,
    extensions: Array.from(extSet).sort(),
    sampleFiles,
    fileNames,
    detectedType,
    detectionReasons,
    detectedClientName,
    matchedExistingClient,
    detectedProjectName,
    detectedDateStr: latestDateStr || formatDateToday(),
  };
}

async function pathExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function resolveNonCollidingPath(targetDir: string, filename: string): Promise<string> {
  const initialPath = path.join(targetDir, filename);
  if (!(await pathExists(initialPath))) {
    return initialPath;
  }
  const ext = path.extname(filename);
  const stem = filename.slice(0, filename.length - ext.length);
  let counter = 1;
  while (counter < 10000) {
    const candidate = path.join(targetDir, `${stem}_${counter}${ext}`);
    if (!(await pathExists(candidate))) {
      return candidate;
    }
    counter++;
  }
  throw new Error(`Could not resolve unique filename for ${filename}`);
}

async function resolveBumpedPath(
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
  return resolveNonCollidingPath(targetDir, filename);
}

/**
 * Creates/reuses the target `[Year]/[Month]/[Date]/[Client]/[Project]` folder and extracts
 * all non-ignored files from the ZIP archive into it with Zip-Slip and collision protection.
 */
export async function extractZipArchiveToProject(
  request: ExtractZipRequest
): Promise<ExtractZipResult> {
  const resolvedZip = path.resolve(request.zipPath);
  const buf = await fs.readFile(resolvedZip);
  const allEntries = parseZipCentralDirectory(buf);
  const fileEntries = allEntries.filter((e) => !e.isDirectory && !isIgnoredZipEntry(e.entryPath));

  // Create or reuse the target project folder hierarchy
  const projectRes = await createProjectHierarchy({
    rootDir: request.rootDir,
    clientName: request.clientName,
    projectName: request.projectName,
    dateStr: request.dateStr,
  });

  // Detect if every file in the ZIP sits under a single common top-level wrapper folder
  // (e.g. `MyProject/file1.png`, `MyProject/Exports/file2.jpg`) and strip that redundant wrapper.
  let commonTopDir: string | null = null;
  if (fileEntries.length > 0) {
    const firstParts = fileEntries[0].entryPath.split('/');
    if (firstParts.length > 1) {
      const candidate = firstParts[0];
      const allShareTop = fileEntries.every((e) => {
        const parts = e.entryPath.split('/');
        return parts.length > 1 && parts[0] === candidate;
      });
      if (allShareTop) {
        commonTopDir = candidate;
      }
    }
  }

  let extractedCount = 0;
  let skippedCount = 0;

  for (const entry of fileEntries) {
    let relPath = entry.entryPath;
    if (commonTopDir && relPath.startsWith(`${commonTopDir}/`)) {
      relPath = relPath.slice(commonTopDir.length + 1);
    }

    const segments = relPath
      .split('/')
      .filter((s) => s.length > 0 && s !== '.' && s !== '..');
    if (segments.length === 0) {
      skippedCount++;
      continue;
    }

    const fileName = segments[segments.length - 1];
    const subDirs = segments.slice(0, -1).map((s) => sanitizeFolderName(s) || s);
    const targetDir =
      subDirs.length > 0
        ? path.join(projectRes.projectPath, ...subDirs)
        : projectRes.projectPath;

    // Zip-Slip guard: ensure destination stays strictly inside the project directory
    assertWithinRoot(targetDir, projectRes.projectPath);
    await fs.mkdir(targetDir, { recursive: true });

    const directTargetPath = path.join(targetDir, fileName);
    let safeTargetPath: string;
    if (request.conflictAction === 'overwrite') {
      safeTargetPath = directTargetPath;
    } else if (request.conflictAction === 'bump' && (await pathExists(directTargetPath))) {
      safeTargetPath = await resolveBumpedPath(targetDir, fileName, request.dateStr);
    } else {
      safeTargetPath = await resolveNonCollidingPath(targetDir, fileName);
    }
    assertWithinRoot(safeTargetPath, projectRes.projectPath);

    try {
      const fileData = readZipEntryData(buf, entry);
      await fs.writeFile(safeTargetPath, fileData);
      extractedCount++;
    } catch {
      skippedCount++;
    }
  }

  const projectId = `${projectRes.clientName.toLowerCase()}::${projectRes.projectName.toLowerCase()}`;

  return {
    clientName: projectRes.clientName,
    projectName: projectRes.projectName,
    projectId,
    dateStr: projectRes.dateStr,
    projectPath: projectRes.projectPath,
    extractedCount,
    skippedCount,
    isCanva: request.isCanva,
    createdPaths: projectRes.createdPaths,
  };
}

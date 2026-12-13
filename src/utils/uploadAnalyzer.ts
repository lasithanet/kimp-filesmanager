import {
  ClientSummary,
  ProjectSummary,
  ScannedFile,
  WorkspaceHierarchy,
} from '../shared/types';
import {
  CANVA_DESIGNS_CLIENT,
  formatDateToday,
  parseCreativeFilename,
} from '../shared/parser';

const LEADING_VER_REV_PREFIX_REGEX = /^(?:r|rev|revision|v|ver|version|page|pg)\s*\d+[-_\s]+/i;

function stripLeadingVersionPrefix(name: string): string {
  let current = name.trim();
  while (LEADING_VER_REV_PREFIX_REGEX.test(current)) {
    current = current.replace(LEADING_VER_REV_PREFIX_REGEX, '').trim();
  }
  return current;
}

function normKey(value: string): string {
  return value.trim().toLowerCase().replace(/[\s_-]+/g, '');
}

export interface DuplicateWorkspaceMatch {
  fileName: string;
  locations: string[];
}

export interface AutoUploadGroup {
  client: ClientSummary;
  project: ProjectSummary;
  isCanva: boolean;
  sourcePaths: string[];
}

export interface AnalyzedUploadBatch {
  sourcePaths: string[];
  fileNames: string[];
  allValidNaming: boolean;
  allTargetFoldersExist: boolean;
  canSilentAutoUpload: boolean;
  autoUploadGroups: AutoUploadGroup[];
  duplicateMatches: DuplicateWorkspaceMatch[];
  detectedClientName: string;
  matchedClient: ClientSummary | null;
  detectedProjectName: string;
  matchedProject: ProjectSummary | null;
  detectedDateStr: string;
  detectedIsCanva: boolean;
}

export function analyzeDroppedFilesBatch(
  sourcePaths: string[],
  hierarchy: WorkspaceHierarchy,
  workspaceFiles: ScannedFile[]
): AnalyzedUploadBatch {
  const fileNames = sourcePaths.map((p) => p.split(/[\\/]/).filter(Boolean).pop() ?? p);

  // Build workspace duplicate lookup by lowercase basename
  const wsByLowerName = new Map<string, string[]>();
  for (const wf of workspaceFiles) {
    const key = wf.name.toLowerCase();
    const list = wsByLowerName.get(key) ?? [];
    list.push(wf.relativePath || wf.fullPath);
    wsByLowerName.set(key, list);
  }

  const duplicateMatches: DuplicateWorkspaceMatch[] = [];
  const seenDupNames = new Set<string>();
  for (const fileName of fileNames) {
    const key = fileName.toLowerCase();
    if (seenDupNames.has(key)) continue;
    const locs = wsByLowerName.get(key);
    if (locs && locs.length > 0) {
      seenDupNames.add(key);
      duplicateMatches.push({ fileName, locations: locs });
    }
  }

  let allValidNaming = sourcePaths.length > 0;
  let allTargetFoldersExist = sourcePaths.length > 0;
  let anyCanva = false;

  const clientVotes = new Map<string, { name: string; count: number }>();
  const projectVotes = new Map<string, { name: string; count: number }>();
  let latestDateStr = '';
  let latestDateTs = 0;

  const groupMap = new Map<string, AutoUploadGroup>();

  for (let i = 0; i < sourcePaths.length; i++) {
    const srcPath = sourcePaths[i];
    const fileName = fileNames[i];
    const stripped = stripLeadingVersionPrefix(fileName);
    const hadLeadingPrefix = stripped !== fileName;
    const parsed = parseCreativeFilename(stripped) ?? parseCreativeFilename(fileName);

    if (!parsed) {
      allValidNaming = false;
      allTargetFoldersExist = false;
      continue;
    }

    const fileIsCanva = Boolean(parsed.isCanva || hadLeadingPrefix);
    if (fileIsCanva) anyCanva = true;

    const cName =
      parsed.clientName && parsed.clientName.toLowerCase() !== CANVA_DESIGNS_CLIENT.toLowerCase()
        ? parsed.clientName
        : '';
    if (cName) {
      const ck = normKey(cName);
      const cur = clientVotes.get(ck);
      clientVotes.set(ck, { name: cur?.name ?? cName, count: (cur?.count ?? 0) + 1 });
    }
    if (parsed.projectName) {
      const pk = normKey(parsed.projectName);
      const cur = projectVotes.get(pk);
      projectVotes.set(pk, {
        name: cur?.name ?? parsed.projectName,
        count: (cur?.count ?? 0) + 1,
      });
    }
    if (parsed.dateTimestamp > latestDateTs) {
      latestDateTs = parsed.dateTimestamp;
      latestDateStr = parsed.dateStr;
    }

    // Check if matching client + project folder already exists in workspace
    const matchedClient =
      hierarchy.clients.find((c) => normKey(c.name) === normKey(parsed.clientName)) ?? null;
    const matchedProject =
      matchedClient?.projects.find((p) => normKey(p.name) === normKey(parsed.projectName)) ?? null;

    if (matchedClient && matchedProject && matchedProject.folderPath) {
      const gKey = matchedProject.id;
      const existingGroup = groupMap.get(gKey);
      if (existingGroup) {
        existingGroup.sourcePaths.push(srcPath);
        if (fileIsCanva) existingGroup.isCanva = true;
      } else {
        groupMap.set(gKey, {
          client: matchedClient,
          project: matchedProject,
          isCanva: fileIsCanva,
          sourcePaths: [srcPath],
        });
      }
    } else {
      allTargetFoldersExist = false;
    }
  }

  let detectedClientName = '';
  let bestClientCount = 0;
  for (const v of clientVotes.values()) {
    if (v.count > bestClientCount) {
      bestClientCount = v.count;
      detectedClientName = v.name;
    }
  }

  let detectedProjectName = '';
  let bestProjectCount = 0;
  for (const v of projectVotes.values()) {
    if (v.count > bestProjectCount) {
      bestProjectCount = v.count;
      detectedProjectName = v.name;
    }
  }

  const matchedClient = detectedClientName
    ? hierarchy.clients.find((c) => normKey(c.name) === normKey(detectedClientName)) ?? null
    : null;
  if (matchedClient) {
    detectedClientName = matchedClient.name;
  }

  const matchedProject =
    matchedClient && detectedProjectName
      ? matchedClient.projects.find((p) => normKey(p.name) === normKey(detectedProjectName)) ?? null
      : null;
  if (matchedProject) {
    detectedProjectName = matchedProject.name;
  }

  const canSilentAutoUpload =
    allValidNaming && allTargetFoldersExist && duplicateMatches.length === 0;

  return {
    sourcePaths,
    fileNames,
    allValidNaming,
    allTargetFoldersExist,
    canSilentAutoUpload,
    autoUploadGroups: Array.from(groupMap.values()),
    duplicateMatches,
    detectedClientName,
    matchedClient,
    detectedProjectName,
    matchedProject,
    detectedDateStr: latestDateStr || formatDateToday(),
    detectedIsCanva: anyCanva,
  };
}

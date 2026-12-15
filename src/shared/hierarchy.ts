import {
  ClientSummary,
  DateGroupSummary,
  FilterState,
  ProjectSummary,
  RevisionGroup,
  ScannedFile,
  ScannedFolder,
  UserCreatedProjectRecord,
  VersionGroup,
  WorkspaceHierarchy,
  WorkspaceScanResult,
} from './types';
import {
  compareVersionRevision,
  formatRevisionLabel,
  formatVersionLabel,
  formatVersionRevisionBadge,
  isDateLikeFolderName,
  parseDateString,
  parseProjectFolderPrefix,
} from './parser';

function normalizePathKey(p: string): string {
  return p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
}

function isPathWithin(targetDirKey: string, ancestorDirKey: string): boolean {
  return targetDirKey === ancestorDirKey || targetDirKey.startsWith(`${ancestorDirKey}/`);
}

function getAncestorDirKeys(dirPath: string, rootKey: string): string[] {
  const norm = normalizePathKey(dirPath);
  if (!norm || norm === rootKey) return [];
  const parts = norm.split('/');
  const rootParts = rootKey.split('/');
  if (parts.length <= rootParts.length) return [];
  const ancestors: string[] = [];
  for (let len = parts.length; len > rootParts.length; len--) {
    ancestors.push(parts.slice(0, len).join('/'));
  }
  return ancestors;
}

function folderNameMatchesProject(
  folderName: string,
  clientName: string,
  projectName: string
): boolean {
  if (isDateLikeFolderName(folderName)) return false;
  const norm = (s: string) => s.toLowerCase().replace(/[\s_-]+/g, '');
  const stripped = folderName.trim().replace(/[-_]+$/, '').trim().toLowerCase();
  if (stripped === projectName.toLowerCase() || norm(stripped) === norm(projectName)) {
    return true;
  }
  const prefix = parseProjectFolderPrefix(folderName);
  return (
    prefix !== null &&
    norm(prefix.clientName) === norm(clientName) &&
    norm(prefix.projectName) === norm(projectName)
  );
}

function joinPathLike(base: string, segment: string): string {
  const sep = base.includes('\\') ? '\\' : '/';
  const cleanBase = base.replace(/[\\/]+$/, '');
  return `${cleanBase}${sep}${segment}`;
}

export function buildWorkspaceHierarchy(scan: WorkspaceScanResult): WorkspaceHierarchy {
  const rootKey = normalizePathKey(scan.rootDir);

  const folderMap = new Map<string, ScannedFolder>();
  const subfoldersByParentDir = new Map<string, ScannedFolder[]>();
  const filesByParentDir = new Map<string, ScannedFile[]>();
  const unmatchedFilesByParentDir = new Map<string, ScannedFile[]>();

  for (const folder of scan.folders) {
    const key = normalizePathKey(folder.fullPath);
    folderMap.set(key, folder);
    const parentKey = normalizePathKey(folder.parentDir);
    const siblings = subfoldersByParentDir.get(parentKey) ?? [];
    siblings.push(folder);
    subfoldersByParentDir.set(parentKey, siblings);
  }

  for (const list of subfoldersByParentDir.values()) {
    list.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  }

  const projectsPerDir = new Map<string, Set<string>>();
  const clientsPerDir = new Map<string, Set<string>>();

  for (const file of scan.files) {
    if (!file.parsed) continue;
    const parentKey = normalizePathKey(file.parentDir);
    const siblings = filesByParentDir.get(parentKey) ?? [];
    siblings.push(file);
    filesByParentDir.set(parentKey, siblings);

    const cKey = file.parsed.clientName.toLowerCase();
    const pId = `${cKey}::${file.parsed.projectName.toLowerCase()}`;
    const pSet = projectsPerDir.get(parentKey) ?? new Set<string>();
    pSet.add(pId);
    projectsPerDir.set(parentKey, pSet);

    const cSet = clientsPerDir.get(parentKey) ?? new Set<string>();
    cSet.add(cKey);
    clientsPerDir.set(parentKey, cSet);
  }

  const rawUnmatchedFiles = scan.unmatchedFiles ?? [];
  for (const uf of rawUnmatchedFiles) {
    const parentKey = normalizePathKey(uf.parentDir);
    const list = unmatchedFilesByParentDir.get(parentKey) ?? [];
    list.push(uf);
    unmatchedFilesByParentDir.set(parentKey, list);
  }

  // Top-level valid physical folders directly inside rootDir (skip date/year/month folders)
  const topLevelFolders = subfoldersByParentDir.get(rootKey) ?? [];
  const topFolderByLowerName = new Map<string, ScannedFolder>();
  for (const folder of topLevelFolders) {
    if (!isDateLikeFolderName(folder.name)) {
      topFolderByLowerName.set(folder.name.trim().replace(/[-_]+$/, '').trim().toLowerCase(), folder);
    }
  }

  // Also index all non-date valid folders by normalized name so Clients nested under
  // year/month folders (e.g. `2026 / December 2026 / PrintsAndVinyl`) still bind to disk paths.
  const nestedClientFoldersByLowerName = new Map<string, ScannedFolder[]>();
  for (const folder of scan.folders) {
    if (isDateLikeFolderName(folder.name)) continue;
    const key = folder.name.trim().replace(/[-_]+$/, '').trim().toLowerCase();
    const list = nestedClientFoldersByLowerName.get(key) ?? [];
    list.push(folder);
    nestedClientFoldersByLowerName.set(key, list);
  }

  // Collect clients strictly from valid, parsed files (NEVER pre-seed empty/unmatched folders)
  interface ClientBucket {
    name: string;
    physicalFolder: ScannedFolder | null;
    structuredFiles: ScannedFile[];
  }

  const clientBuckets = new Map<string, ClientBucket>();

  const getOrCreateClientBucket = (name: string): ClientBucket => {
    const key = name.toLowerCase();
    const existing = clientBuckets.get(key);
    if (existing) {
      return existing;
    }
    const matchedTop = topFolderByLowerName.get(key) ?? null;
    const bucket: ClientBucket = {
      name,
      physicalFolder: matchedTop,
      structuredFiles: [],
    };
    clientBuckets.set(key, bucket);
    return bucket;
  };

  // Track global metadata for filters
  const globalDesigners = new Set<string>();
  const globalExtensions = new Set<string>();
  const globalDateMap = new Map<string, number>();

  let totalStructuredFiles = 0;

  for (const file of scan.files) {
    if (!file.parsed) continue;

    totalStructuredFiles++;
    if (file.extensionUpper) {
      globalExtensions.add(file.extensionUpper);
    }

    const { clientName, designerCode, dateStr, dateTimestamp } = file.parsed;
    if (designerCode) globalDesigners.add(designerCode);
    globalDateMap.set(dateStr, dateTimestamp);

    const bucket = getOrCreateClientBucket(clientName);
    bucket.structuredFiles.push(file);
  }

  // Also include explicitly user-created Projects (from Create Project flow) even while empty
  const userProjectsByClient = new Map<string, UserCreatedProjectRecord[]>();
  for (const ucp of scan.userCreatedProjects ?? []) {
    if (!ucp.clientName || !ucp.projectName) continue;
    const ucpKey = normalizePathKey(ucp.folderPath);
    if (!isPathWithin(ucpKey, rootKey)) continue;
    getOrCreateClientBucket(ucp.clientName);
    const cKey = ucp.clientName.toLowerCase();
    const list = userProjectsByClient.get(cKey) ?? [];
    list.push(ucp);
    userProjectsByClient.set(cKey, list);
  }

  // Collect ownership metadata so unmatched files can be grouped under the right project / client / root
  interface PendingProjectMeta {
    clientName: string;
    projectName: string;
    projectId: string;
    folderPath: string;
    hasDedicatedFolder: boolean;
    files: ScannedFile[];
    customSubfolders: ScannedFolder[];
    ownedDirKeys: string[];
    uncategorizedFiles: ScannedFile[];
    fallbackDateStr?: string;
    fallbackMtimeMs?: number;
  }

  interface PendingClientMeta {
    name: string;
    clientKey: string;
    folderPath: string;
    hasPhysicalFolder: boolean;
    structuredFiles: ScannedFile[];
    projects: PendingProjectMeta[];
    customSubfolders: ScannedFolder[];
    ownedDirKeys: string[];
    directUncategorizedFiles: ScannedFile[];
  }

  const pendingClients: PendingClientMeta[] = [];

  for (const bucket of clientBuckets.values()) {
    // If client folder wasn't directly at root (e.g. lives inside `2026 / December 2026 / PrintsAndVinyl`),
    // locate the matching non-date ancestor folder containing this client's files.
    if (!bucket.physicalFolder) {
      const candidates = nestedClientFoldersByLowerName.get(bucket.name.toLowerCase()) ?? [];
      const matchingAncestor = candidates.find((cand) => {
        const candKey = normalizePathKey(cand.fullPath);
        return (
          bucket.structuredFiles.some((f) =>
            isPathWithin(normalizePathKey(f.parentDir), candKey)
          ) ||
          (userProjectsByClient.get(bucket.name.toLowerCase()) ?? []).some((up) =>
            isPathWithin(normalizePathKey(up.folderPath), candKey)
          )
        );
      });
      if (matchingAncestor) {
        bucket.physicalFolder = matchingAncestor;
      }
    }

    if (bucket.physicalFolder) {
      const cleanPhysicalName = bucket.physicalFolder.name.trim().replace(/[-_]+$/, '').trim();
      if (cleanPhysicalName.toLowerCase() === bucket.name.toLowerCase()) {
        bucket.name = cleanPhysicalName;
      }
    }

    const clientFolderPath = bucket.physicalFolder
      ? bucket.physicalFolder.fullPath
      : inferClientFolderPath(scan.rootDir, bucket.name, bucket.structuredFiles);

    const clientFolderKey = normalizePathKey(clientFolderPath);
    const clientDirectSubfolders = bucket.physicalFolder
      ? subfoldersByParentDir.get(clientFolderKey) ?? []
      : [];

    // Group structured files by Project
    const projectMap = new Map<string, ScannedFile[]>();
    for (const file of bucket.structuredFiles) {
      if (!file.parsed) continue;
      const pKey = file.parsed.projectName.toLowerCase();
      const list = projectMap.get(pKey) ?? [];
      list.push(file);
      projectMap.set(pKey, list);
    }

    const pendingProjects: PendingProjectMeta[] = [];
    const matchedSubfolderKeys = new Set<string>();

    for (const projectFiles of projectMap.values()) {
      const canonicalProjectName = projectFiles[0].parsed!.projectName;
      const projectId = `${bucket.name.toLowerCase()}::${canonicalProjectName.toLowerCase()}`;

      const matchesProjectFolder = (sf: ScannedFolder): boolean =>
        folderNameMatchesProject(sf.name, bucket.name, canonicalProjectName);

      const dedicatedFolder =
        clientDirectSubfolders.find(matchesProjectFolder) ??
        topLevelFolders.find(matchesProjectFolder) ??
        scan.folders.find((sf) => {
          if (!matchesProjectFolder(sf)) return false;
          const sfKey = normalizePathKey(sf.fullPath);
          return projectFiles.some((f) => isPathWithin(normalizePathKey(f.parentDir), sfKey));
        }) ??
        null;

      if (dedicatedFolder) {
        matchedSubfolderKeys.add(normalizePathKey(dedicatedFolder.fullPath));
      }

      const projectFolderPath = dedicatedFolder
        ? dedicatedFolder.fullPath
        : inferProjectFolderPath(clientFolderPath, canonicalProjectName, projectFiles, bucket.physicalFolder !== null);

      const projectFolderKey = normalizePathKey(projectFolderPath);
      const projectSubfolders = dedicatedFolder
        ? subfoldersByParentDir.get(projectFolderKey) ?? []
        : [];

      const ownedDirSet = new Set<string>();
      if (dedicatedFolder) {
        const dedicatedKey = normalizePathKey(dedicatedFolder.fullPath);
        if (dedicatedKey !== rootKey && dedicatedKey !== clientFolderKey) {
          ownedDirSet.add(dedicatedKey);
        }
      }

      for (const pf of projectFiles) {
        const dirKey = normalizePathKey(pf.parentDir);
        for (const ancKey of getAncestorDirKeys(pf.parentDir, rootKey)) {
          const folderObj = folderMap.get(ancKey);
          const ancName = folderObj?.name ?? ancKey.split('/').pop() ?? '';
          if (ancName && folderNameMatchesProject(ancName, bucket.name, canonicalProjectName)) {
            ownedDirSet.add(ancKey);
          }
        }
        if (
          dirKey !== rootKey &&
          (!bucket.physicalFolder || dirKey !== clientFolderKey) &&
          projectsPerDir.get(dirKey)?.size === 1
        ) {
          ownedDirSet.add(dirKey);
        }
      }

      pendingProjects.push({
        clientName: bucket.name,
        projectName: canonicalProjectName,
        projectId,
        folderPath: projectFolderPath,
        hasDedicatedFolder: dedicatedFolder !== null,
        files: projectFiles,
        customSubfolders: projectSubfolders,
        ownedDirKeys: Array.from(ownedDirSet).sort((a, b) => b.length - a.length),
        uncategorizedFiles: [],
      });
    }

    // Surface user-created empty projects under this client and attach newer date folders to existing projects
    const clientUserProjects = [...(userProjectsByClient.get(bucket.name.toLowerCase()) ?? [])].sort(
      (a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)
    );
    for (const ucp of clientUserProjects) {
      const pKey = ucp.projectName.toLowerCase();
      const ucpFolderKey = normalizePathKey(ucp.folderPath);
      matchedSubfolderKeys.add(ucpFolderKey);
      const ucpSubfolders = subfoldersByParentDir.get(ucpFolderKey) ?? [];
      const folderObj = folderMap.get(ucpFolderKey);

      const existingPending = pendingProjects.find(
        (p) => p.projectName.toLowerCase() === pKey
      );
      if (existingPending) {
        if (!existingPending.ownedDirKeys.includes(ucpFolderKey)) {
          existingPending.ownedDirKeys.push(ucpFolderKey);
          existingPending.ownedDirKeys.sort((a, b) => b.length - a.length);
        }

        // Merge any subfolders inside this user-created project folder
        const seenSubKeys = new Set(
          existingPending.customSubfolders.map((sf) => normalizePathKey(sf.fullPath))
        );
        for (const sub of ucpSubfolders) {
          const subKey = normalizePathKey(sub.fullPath);
          if (!seenSubKeys.has(subKey)) {
            seenSubKeys.add(subKey);
            existingPending.customSubfolders.push(sub);
          }
        }

        // If this user-created folder exists on disk and is newer than existing files, point folderPath to it
        const latestExistingFileTs = existingPending.files.reduce(
          (max, f) => Math.max(max, f.parsed?.dateTimestamp ?? 0),
          0
        );
        const ucpDateTs = parseDateString(ucp.dateStr)?.timestamp ?? 0;
        const existingFallbackTs = existingPending.fallbackMtimeMs ?? 0;
        if (
          folderObj &&
          (ucpDateTs >= latestExistingFileTs || ucp.createdAt > existingFallbackTs)
        ) {
          existingPending.folderPath = ucp.folderPath;
          existingPending.hasDedicatedFolder = true;
          existingPending.fallbackDateStr = ucp.dateStr;
          existingPending.fallbackMtimeMs = Math.max(
            existingFallbackTs,
            folderObj.mtimeMs || ucp.createdAt
          );
        }
        continue;
      }

      pendingProjects.push({
        clientName: bucket.name,
        projectName: ucp.projectName,
        projectId: `${bucket.name.toLowerCase()}::${pKey}`,
        folderPath: ucp.folderPath,
        hasDedicatedFolder: true,
        files: [],
        customSubfolders: ucpSubfolders,
        ownedDirKeys: [ucpFolderKey],
        uncategorizedFiles: [],
        fallbackDateStr: ucp.dateStr,
        fallbackMtimeMs: folderObj?.mtimeMs || ucp.createdAt,
      });
    }

    const customSubfolders = clientDirectSubfolders.filter(
      (sf) => !matchedSubfolderKeys.has(normalizePathKey(sf.fullPath))
    );

    const clientOwnedSet = new Set<string>();
    const clientKey = bucket.name.toLowerCase();
    if (bucket.physicalFolder && clientFolderKey !== rootKey) {
      clientOwnedSet.add(clientFolderKey);
    }
    for (const sf of customSubfolders) {
      clientOwnedSet.add(normalizePathKey(sf.fullPath));
    }
    for (const f of bucket.structuredFiles) {
      const fDirKey = normalizePathKey(f.parentDir);
      if (fDirKey !== rootKey && clientsPerDir.get(fDirKey)?.size === 1) {
        clientOwnedSet.add(fDirKey);
      }
      for (const ancKey of getAncestorDirKeys(f.parentDir, rootKey)) {
        const ancName = (folderMap.get(ancKey)?.name ?? ancKey.split('/').pop() ?? '')
          .trim()
          .toLowerCase();
        if (ancName === clientKey) {
          clientOwnedSet.add(ancKey);
        }
      }
    }

    pendingClients.push({
      name: bucket.name,
      clientKey,
      folderPath: clientFolderPath,
      hasPhysicalFolder: bucket.physicalFolder !== null,
      structuredFiles: bucket.structuredFiles,
      projects: pendingProjects,
      customSubfolders,
      ownedDirKeys: Array.from(clientOwnedSet).sort((a, b) => b.length - a.length),
      directUncategorizedFiles: [],
    });
  }

  // Assign each unmatched file to the most specific project, client, or root
  const rootUncategorizedFiles: ScannedFile[] = [];

  if (rawUnmatchedFiles.length > 0) {
    const projectDirRules: Array<{ dirKey: string; project: PendingProjectMeta }> = [];
    const clientDirRules: Array<{ dirKey: string; client: PendingClientMeta }> = [];

    for (const pc of pendingClients) {
      for (const dk of pc.ownedDirKeys) {
        clientDirRules.push({ dirKey: dk, client: pc });
      }
      for (const pp of pc.projects) {
        for (const dk of pp.ownedDirKeys) {
          projectDirRules.push({ dirKey: dk, project: pp });
        }
      }
    }

    projectDirRules.sort((a, b) => b.dirKey.length - a.dirKey.length);
    clientDirRules.sort((a, b) => b.dirKey.length - a.dirKey.length);

    const allPendingProjects = pendingClients.flatMap((c) => c.projects);
    const isSingleProjectRoot =
      pendingClients.length === 1 && pendingClients[0].projects.length === 1;

    for (const uf of rawUnmatchedFiles) {
      const ufDirKey = normalizePathKey(uf.parentDir);

      // 1. Most specific project folder match
      const dirProjectMatch = projectDirRules.find((r) => isPathWithin(ufDirKey, r.dirKey));
      if (dirProjectMatch) {
        dirProjectMatch.project.uncategorizedFiles.push(uf);
        continue;
      }

      // 2. Project filename prefix match (e.g. Client-Project-draft.jpg)
      const lowerName = uf.name.toLowerCase();
      const prefixProjectMatch = allPendingProjects.find((pp) => {
        const cLow = pp.clientName.toLowerCase();
        const pLow = pp.projectName.toLowerCase();
        const hyphenPrefix = `${cLow}-${pLow}`;
        const underPrefix = `${cLow}_${pLow}`;
        const matchedLen = lowerName.startsWith(hyphenPrefix)
          ? hyphenPrefix.length
          : lowerName.startsWith(underPrefix)
            ? underPrefix.length
            : 0;
        if (!matchedLen) return false;
        const nextChar = lowerName[matchedLen];
        return nextChar === '-' || nextChar === '_' || nextChar === '.' || nextChar === ' ';
      });
      if (prefixProjectMatch) {
        prefixProjectMatch.uncategorizedFiles.push(uf);
        continue;
      }

      // 3. Most specific client folder match
      const dirClientMatch = clientDirRules.find((r) => isPathWithin(ufDirKey, r.dirKey));
      if (dirClientMatch) {
        const onlyProject =
          dirClientMatch.client.projects.length === 1
            ? dirClientMatch.client.projects[0]
            : null;
        if (
          onlyProject &&
          !onlyProject.hasDedicatedFolder &&
          ufDirKey === normalizePathKey(dirClientMatch.client.folderPath)
        ) {
          onlyProject.uncategorizedFiles.push(uf);
        } else {
          dirClientMatch.client.directUncategorizedFiles.push(uf);
        }
        continue;
      }

      // 4. Client filename prefix match
      const prefixClientMatch = pendingClients.find(
        (pc) =>
          lowerName.startsWith(`${pc.clientKey}-`) ||
          lowerName.startsWith(`${pc.clientKey}_`)
      );
      if (prefixClientMatch) {
        prefixClientMatch.directUncategorizedFiles.push(uf);
        continue;
      }

      // 5. Single-project workspace root fallback (e.g. user opened a project folder directly as root)
      if (isSingleProjectRoot) {
        pendingClients[0].projects[0].uncategorizedFiles.push(uf);
        continue;
      }

      rootUncategorizedFiles.push(uf);
    }
  }

  // Build ClientSummary list
  const clients: ClientSummary[] = [];

  for (const pc of pendingClients) {
    const projects: ProjectSummary[] = pc.projects.map((pp) =>
      buildProjectSummary({
        clientName: pp.clientName,
        projectName: pp.projectName,
        folderPath: pp.folderPath,
        hasDedicatedFolder: pp.hasDedicatedFolder,
        files: pp.files,
        customSubfolders: pp.customSubfolders,
        uncategorizedFiles: pp.uncategorizedFiles,
        fallbackDateStr: pp.fallbackDateStr,
        fallbackMtimeMs: pp.fallbackMtimeMs,
      })
    );

    // Sort projects by latest date / last modified newest-first, then name
    projects.sort((a, b) => {
      if (b.latestDateMs !== a.latestDateMs) return b.latestDateMs - a.latestDateMs;
      if (b.lastModifiedMs !== a.lastModifiedMs) return b.lastModifiedMs - a.lastModifiedMs;
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });

    const clientDesigners = new Set<string>();
    const clientExtensions = new Set<string>();
    let lastModifiedMs =
      clientBuckets.get(pc.clientKey)?.physicalFolder?.mtimeMs ?? 0;

    for (const p of projects) {
      if (p.lastModifiedMs > lastModifiedMs) lastModifiedMs = p.lastModifiedMs;
    }

    for (const f of pc.structuredFiles) {
      if (f.parsed?.designerCode) clientDesigners.add(f.parsed.designerCode);
      if (f.extensionUpper) clientExtensions.add(f.extensionUpper);
      if (f.mtimeMs > lastModifiedMs) lastModifiedMs = f.mtimeMs;
    }

    const directUncatSorted = [...pc.directUncategorizedFiles].sort(
      (a, b) => b.mtimeMs - a.mtimeMs
    );
    const allClientUncat = [
      ...directUncatSorted,
      ...projects.flatMap((p) => p.uncategorizedFiles),
    ];

    clients.push({
      id: pc.clientKey,
      name: pc.name,
      folderPath: pc.folderPath,
      hasPhysicalFolder: pc.hasPhysicalFolder,
      projectCount: projects.length,
      totalFileCount: pc.structuredFiles.length + allClientUncat.length,
      structuredFileCount: pc.structuredFiles.length,
      uncategorizedFileCount: allClientUncat.length,
      lastModifiedMs,
      designers: Array.from(clientDesigners).sort(),
      extensions: Array.from(clientExtensions).sort(),
      projects,
      customSubfolders: pc.customSubfolders,
      directUncategorizedFiles: directUncatSorted,
      allUncategorizedFiles: allClientUncat,
    });
  }

  // Sort clients by lastModifiedMs descending, then alphabetically
  clients.sort((a, b) => {
    if (b.lastModifiedMs !== a.lastModifiedMs) return b.lastModifiedMs - a.lastModifiedMs;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  });

  const allDates = Array.from(globalDateMap.entries())
    .map(([dateStr, dateTimestamp]) => ({ dateStr, dateTimestamp }))
    .sort((a, b) => b.dateTimestamp - a.dateTimestamp);

  rootUncategorizedFiles.sort((a, b) => b.mtimeMs - a.mtimeMs);
  const totalUncategorizedFiles = rawUnmatchedFiles.length;

  return {
    rootDir: scan.rootDir,
    rootName: scan.rootName,
    clients,
    rootUncategorizedFiles,
    allDesigners: Array.from(globalDesigners).sort(),
    allExtensions: Array.from(globalExtensions).sort(),
    allDates,
    totalFileCount: totalStructuredFiles + totalUncategorizedFiles,
    totalStructuredFiles,
    totalUncategorizedFiles,
    folderMap,
    filesByParentDir,
    unmatchedFilesByParentDir,
    subfoldersByParentDir,
  };
}

function inferClientFolderPath(rootDir: string, clientName: string, files: ScannedFile[]): string {
  if (files.length === 0) return joinPathLike(rootDir, clientName);
  // If all files live inside rootDir directly, return rootDir so "Open in Explorer" opens where the files actually are
  const rootKey = normalizePathKey(rootDir);
  if (files.every((f) => normalizePathKey(f.parentDir) === rootKey)) {
    return rootDir;
  }
  return files[0].parentDir;
}

function inferProjectFolderPath(
  clientFolderPath: string,
  _projectName: string,
  files: ScannedFile[],
  hasClientPhysicalFolder: boolean
): string {
  if (files.length === 0) return clientFolderPath;
  // Check if all files share a single common parent directory
  const firstDir = files[0].parentDir;
  const firstKey = normalizePathKey(firstDir);
  if (files.every((f) => normalizePathKey(f.parentDir) === firstKey)) {
    return firstDir;
  }
  return hasClientPhysicalFolder ? clientFolderPath : firstDir;
}

function buildProjectSummary(params: {
  clientName: string;
  projectName: string;
  folderPath: string;
  hasDedicatedFolder: boolean;
  files: ScannedFile[];
  customSubfolders: ScannedFolder[];
  uncategorizedFiles: ScannedFile[];
  fallbackDateStr?: string;
  fallbackMtimeMs?: number;
}): ProjectSummary {
  const {
    clientName,
    projectName,
    folderPath,
    hasDedicatedFolder,
    files,
    customSubfolders,
    uncategorizedFiles,
    fallbackDateStr,
    fallbackMtimeMs,
  } = params;

  const designers = new Set<string>();
  const extensions = new Set<string>();
  const dimensionsSet = new Set<string>();
  let latestVersion: number | null = null;
  let latestRevision: number | null = null;
  let earliestDateMs = Number.POSITIVE_INFINITY;
  let latestDateMs = Number.NEGATIVE_INFINITY;
  let earliestDateStr = '';
  let latestDateStr = '';
  let lastModifiedMs = 0;

  const dateBuckets = new Map<string, { timestamp: number; files: ScannedFile[] }>();

  for (const file of files) {
    const p = file.parsed!;
    if (p.designerCode) designers.add(p.designerCode);
    extensions.add(p.extensionUpper);
    if (p.dimensions) dimensionsSet.add(p.dimensions);

    if (
      p.version !== null &&
      (latestVersion === null ||
        compareVersionRevision(
          { version: p.version, revision: p.revision },
          { version: latestVersion, revision: latestRevision }
        ) > 0)
    ) {
      latestVersion = p.version;
      latestRevision = p.revision;
    }

    if (p.dateTimestamp < earliestDateMs) {
      earliestDateMs = p.dateTimestamp;
      earliestDateStr = p.dateStr;
    }
    if (p.dateTimestamp > latestDateMs) {
      latestDateMs = p.dateTimestamp;
      latestDateStr = p.dateStr;
    }
    if (file.mtimeMs > lastModifiedMs) {
      lastModifiedMs = file.mtimeMs;
    }

    const bucket = dateBuckets.get(p.dateStr);
    if (bucket) {
      bucket.files.push(file);
    } else {
      dateBuckets.set(p.dateStr, { timestamp: p.dateTimestamp, files: [file] });
    }
  }

  for (const uf of uncategorizedFiles) {
    if (uf.mtimeMs > lastModifiedMs) lastModifiedMs = uf.mtimeMs;
  }

  if (files.length === 0 && fallbackDateStr) {
    const parsedFallback = parseDateString(fallbackDateStr);
    earliestDateStr = parsedFallback?.normalized ?? fallbackDateStr;
    latestDateStr = earliestDateStr;
    if (parsedFallback) {
      earliestDateMs = parsedFallback.timestamp;
      latestDateMs = parsedFallback.timestamp;
    }
  }
  if (fallbackMtimeMs && fallbackMtimeMs > lastModifiedMs) {
    lastModifiedMs = fallbackMtimeMs;
  }

  const dates: DateGroupSummary[] = Array.from(dateBuckets.entries())
    .map(([dateStr, { timestamp, files: dateFiles }]) =>
      buildDateGroupSummary(dateStr, timestamp, dateFiles)
    )
    .sort((a, b) => b.dateTimestamp - a.dateTimestamp);

  const dateRangeLabel =
    earliestDateStr === latestDateStr
      ? latestDateStr
      : `${earliestDateStr} – ${latestDateStr}`;

  const latestVersionLabel =
    latestVersion !== null
      ? `Latest: ${formatVersionRevisionBadge(latestVersion, latestRevision)}`
      : 'Standard';

  return {
    id: `${clientName.toLowerCase()}::${projectName.toLowerCase()}`,
    clientName,
    name: projectName,
    folderPath,
    hasDedicatedFolder,
    latestVersion,
    latestRevision,
    latestVersionLabel,
    designers: Array.from(designers).sort(),
    extensions: Array.from(extensions).sort(),
    dimensionsList: Array.from(dimensionsSet).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true })
    ),
    earliestDateStr,
    latestDateStr,
    earliestDateMs: Number.isFinite(earliestDateMs) ? earliestDateMs : 0,
    latestDateMs: Number.isFinite(latestDateMs) ? latestDateMs : 0,
    dateRangeLabel,
    totalFileCount: files.length + uncategorizedFiles.length,
    lastModifiedMs,
    dates,
    customSubfolders,
    uncategorizedFiles: [...uncategorizedFiles].sort((a, b) => b.mtimeMs - a.mtimeMs),
    allFiles: files,
    isCanva: files.some((f) => Boolean(f.parsed?.isCanva)),
  };
}

function buildDateGroupSummary(
  dateStr: string,
  dateTimestamp: number,
  files: ScannedFile[]
): DateGroupSummary {
  const designers = new Set<string>();
  const extensions = new Set<string>();
  const dimensionsSet = new Set<string>();
  let highestVersion: number | null = null;
  let highestRevision: number | null = null;

  const versionMap = new Map<number | null, Map<number | null, ScannedFile[]>>();

  for (const file of files) {
    const p = file.parsed!;
    if (p.designerCode) designers.add(p.designerCode);
    extensions.add(p.extensionUpper);
    if (p.dimensions) dimensionsSet.add(p.dimensions);

    if (
      p.version !== null &&
      (highestVersion === null ||
        compareVersionRevision(
          { version: p.version, revision: p.revision },
          { version: highestVersion, revision: highestRevision }
        ) > 0)
    ) {
      highestVersion = p.version;
      highestRevision = p.revision;
    }

    let revMap = versionMap.get(p.version);
    if (!revMap) {
      revMap = new Map<number | null, ScannedFile[]>();
      versionMap.set(p.version, revMap);
    }
    const list = revMap.get(p.revision) ?? [];
    list.push(file);
    revMap.set(p.revision, list);
  }

  // Place null (Standard) at the top, then sort numeric versions highest-first
  const sortedVersionEntries = Array.from(versionMap.entries()).sort(([a], [b]) => {
    if (a === null && b === null) return 0;
    if (a === null) return -1;
    if (b === null) return 1;
    return b - a;
  });

  const versions: VersionGroup[] = sortedVersionEntries.map(([version, revMap]) => {
    const sortedRevEntries = Array.from(revMap.entries()).sort(([a], [b]) => {
      if (a === null && b === null) return 0;
      if (a === null) return 1;
      if (b === null) return -1;
      return b - a;
    });

    const revisions: RevisionGroup[] = sortedRevEntries.map(([revision, revFiles]) => ({
      revision,
      label: formatRevisionLabel(revision),
      shortLabel: revision !== null ? `R${revision}` : 'Base',
      files: [...revFiles].sort((a, b) => a.name.localeCompare(b.name)),
    }));

    return {
      version,
      label: formatVersionLabel(version),
      shortLabel: version !== null ? `V${version}` : 'Standard',
      revisions,
      files: revisions.flatMap((r) => r.files),
    };
  });

  const sortedFlatFiles = versions.flatMap((v) => v.files);

  return {
    id: dateStr,
    dateStr,
    dateTimestamp,
    fileCount: files.length,
    highestVersion,
    highestRevision,
    highestLabel: formatVersionRevisionBadge(highestVersion, highestRevision),
    designers: Array.from(designers).sort(),
    extensions: Array.from(extensions).sort(),
    dimensionsList: Array.from(dimensionsSet).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true })
    ),
    versions,
    files: sortedFlatFiles,
  };
}

export function getLooseOrganizableFiles(
  hierarchy: WorkspaceHierarchy,
  directory: string
): ScannedFile[] {
  const key = normalizePathKey(directory);
  const directFiles = hierarchy.filesByParentDir.get(key) ?? [];
  return directFiles.filter((f) => f.extension.length > 0);
}

export function hasActiveFilters(filters: FilterState): boolean {
  return Boolean(
    filters.search.trim() || filters.designer || filters.fileType || filters.date
  );
}

function matchesWordPrefix(name: string, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;

  const lowerName = name.trim().toLowerCase();
  if (!lowerName) return false;

  // Split by spaces, hyphens, underscores, or camelCase boundaries
  const words = name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[\s_-]+/)
    .filter(Boolean);

  const queryParts = q.split(/[\s_-]+/).filter(Boolean);
  if (queryParts.length > 1) {
    // Multi-word query: each query word must match the start of words in order (or full name prefix)
    if (lowerName.startsWith(q)) return true;
    let wordIdx = 0;
    for (const qp of queryParts) {
      let found = false;
      while (wordIdx < words.length) {
        if (words[wordIdx].startsWith(qp)) {
          found = true;
          wordIdx++;
          break;
        }
        wordIdx++;
      }
      if (!found) return false;
    }
    return true;
  }

  // Single-word / letter query: match start of the 1st word, 2nd word, or any word
  return words.some((w) => w.startsWith(q));
}

export function fileMatchesFilters(
  file: ScannedFile,
  filters: FilterState,
  _designerMappings: Record<string, string>
): boolean {
  if (filters.designer) {
    if (!file.parsed || file.parsed.designerCode !== filters.designer) {
      return false;
    }
  }
  if (filters.fileType) {
    if (file.extensionUpper !== filters.fileType) {
      return false;
    }
  }
  if (filters.date) {
    if (!file.parsed || file.parsed.dateStr !== filters.date) {
      return false;
    }
  }
  const q = filters.search.trim();
  if (q) {
    if (!file.parsed) return false;
    const matchesClient = matchesWordPrefix(file.parsed.clientName, q);
    const matchesProject = matchesWordPrefix(file.parsed.projectName, q);
    if (!matchesClient && !matchesProject) {
      return false;
    }
  }
  return true;
}

export function searchWorkspace(
  hierarchy: WorkspaceHierarchy,
  allFiles: ScannedFile[],
  filters: FilterState,
  designerMappings: Record<string, string>
): {
  clients: ClientSummary[];
  projects: ProjectSummary[];
  files: ScannedFile[];
} {
  const q = filters.search.trim();
  const hasNonTextFilters = Boolean(filters.designer || filters.fileType || filters.date);

  const matchedFiles = allFiles.filter(
    (f) => f.parsed !== null && fileMatchesFilters(f, filters, designerMappings)
  );

  const matchedClientNames = new Set<string>();
  const matchedProjectIds = new Set<string>();

  for (const f of matchedFiles) {
    if (f.parsed) {
      matchedClientNames.add(f.parsed.clientName.toLowerCase());
      matchedProjectIds.add(
        `${f.parsed.clientName.toLowerCase()}::${f.parsed.projectName.toLowerCase()}`
      );
    }
  }

  const clients = hierarchy.clients.filter((c) => {
    if (q) {
      if (!matchesWordPrefix(c.name, q)) return false;
      return !hasNonTextFilters || matchedClientNames.has(c.name.toLowerCase());
    }
    return matchedClientNames.has(c.name.toLowerCase());
  });

  const projects: ProjectSummary[] = [];
  for (const c of hierarchy.clients) {
    for (const p of c.projects) {
      if (q) {
        const nameMatches =
          matchesWordPrefix(p.name, q) || matchesWordPrefix(p.clientName, q);
        if (!nameMatches) continue;
        if (!hasNonTextFilters || matchedProjectIds.has(p.id)) {
          projects.push(p);
        }
      } else if (matchedProjectIds.has(p.id)) {
        projects.push(p);
      }
    }
  }

  return {
    clients,
    projects,
    files: matchedFiles,
  };
}

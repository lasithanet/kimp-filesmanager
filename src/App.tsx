import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FileArchive, Upload } from './components/HugeIcons';
import {
  AppSettings,
  ClientSummary,
  CreateProjectRequest,
  DateGroupSummary,
  ExtractZipRequest,
  FilterState,
  OrganizeResult,
  ProjectSummary,
  RenameFileItemRequest,
  ScannedFile,
  ScannedFolder,
  UploadFilesRequest,
  WorkspaceScanResult,
} from './shared/types';
import { analyzeDroppedFilesBatch, AnalyzedUploadBatch } from './utils/uploadAnalyzer';
import { isOutboundNativeDragActive } from './utils/nativeDrag';
import {
  buildWorkspaceHierarchy,
  hasActiveFilters,
  searchWorkspace,
} from './shared/hierarchy';
import { Sidebar } from './components/Sidebar';
import { BreadcrumbItem, TopBar } from './components/TopBar';
import { WelcomeScreen } from './components/WelcomeScreen';
import { HomeDashboard } from './components/HomeDashboard';
import { ClientGrid } from './components/ClientGrid';
import { ProjectGrid } from './components/ProjectGrid';
import { DateGrid } from './components/DateGrid';
import { FileBrowser } from './components/FileBrowser';
import { FolderView } from './components/FolderView';
import { UncategorizedView } from './components/UncategorizedView';
import { SearchResultsView } from './components/SearchResultsView';
import { ContextMenu, ContextMenuState } from './components/ContextMenu';
import { FileContextSelection } from './hooks/useFileSelection';
import { NewFolderModal } from './components/NewFolderModal';
import { CreateProjectModal } from './components/CreateProjectModal';
import { ImportZipModal } from './components/ImportZipModal';
import { GlobalFileUploadModal } from './components/GlobalFileUploadModal';
import { CanvaLinksModal } from './components/CanvaLinksModal';
import {
  NamingAssistantModal,
  NamingAssistantPayload,
} from './components/NamingAssistantModal';
import { SettingsView } from './components/SettingsView';
import { ToastContainer, ToastItem } from './components/ToastContainer';
import { UpdateBanner } from './components/UpdateBanner';
import { TitleBar } from './components/TitleBar';

type NavRoute =
  | { kind: 'home' }
  | { kind: 'clients' }
  | { kind: 'client'; clientId: string }
  | { kind: 'project'; clientId: string; projectId: string }
  | { kind: 'date'; clientId: string; projectId: string; dateStr: string }
  | {
      kind: 'folder';
      folderPath: string;
      contextClientId?: string;
      contextProjectId?: string;
    }
  | {
      kind: 'uncategorized';
      scope: 'project' | 'client' | 'root';
      clientId?: string;
      projectId?: string;
    }
  | { kind: 'settings' };

const FALLBACK_SETTINGS: AppSettings = {
  lastRootDir: null,
  recentRootDirs: [],
  designerMappings: {},
  folderTemplates: [
    {
      id: 'standard-project',
      name: 'Standard Project Folders',
      folders: ['01_Source', '02_Exports', '03_Assets', '04_References'],
    },
  ],
  activeTemplateId: 'standard-project',
  defaultViewMode: 'grouped',
  defaultLayout: 'grid',
};

function normalizePathKey(p: string): string {
  return p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
}

function getRouteKey(route: NavRoute): string {
  switch (route.kind) {
    case 'client':
      return `client:${route.clientId}`;
    case 'project':
      return `project:${route.projectId}`;
    case 'date':
      return `date:${route.projectId}:${route.dateStr}`;
    case 'folder':
      return `folder:${route.folderPath}`;
    case 'uncategorized':
      return `uncat:${route.scope}:${route.clientId ?? ''}:${route.projectId ?? ''}`;
    default:
      return route.kind;
  }
}

export const App: React.FC = () => {
  const [settings, setSettings] = useState<AppSettings>(FALLBACK_SETTINGS);
  const [scanResult, setScanResult] = useState<WorkspaceScanResult | null>(null);
  const [isBooting, setIsBooting] = useState(true);
  const [isScanning, setIsScanning] = useState(false);
  const [isWatching, setIsWatching] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);

  const [route, setRoute] = useState<NavRoute>({ kind: 'home' });
  const [filters, setFilters] = useState<FilterState>({
    search: '',
    designer: '',
    fileType: '',
    date: '',
  });
  const [savedSearchFilters, setSavedSearchFilters] = useState<FilterState | null>(null);
  const [viewMode, setViewMode] = useState<'grouped' | 'flat'>('grouped');
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [dimensionFilter, setDimensionFilter] = useState<string>('');

  // Overlays & modals
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [newFolderDir, setNewFolderDir] = useState<string | null>(null);
  const [createProjectModal, setCreateProjectModal] = useState<{
    open: boolean;
    lockedClientName: string | null;
  }>({ open: false, lockedClientName: null });
  const [namingPayload, setNamingPayload] = useState<NamingAssistantPayload | null>(null);
  const [pendingTrashPaths, setPendingTrashPaths] = useState<Set<string>>(() => new Set());
  const [importZipPath, setImportZipPath] = useState<string | null>(null);
  const [uploadBatch, setUploadBatch] = useState<AnalyzedUploadBatch | null>(null);
  const [canvaLinksProject, setCanvaLinksProject] = useState<{
    folderPath: string;
    name: string;
  } | null>(null);
  const [isZipDragOver, setIsZipDragOver] = useState(false);
  const [dragHasOnlyZip, setDragHasOnlyZip] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Coalesce concurrent scans triggered by rapid filesystem events
  const activeRootRef = useRef<string | null>(null);
  const scanInFlightRef = useRef(false);
  const rescanPendingRef = useRef(false);

  const pushToast = useCallback(
    (toast: Omit<ToastItem, 'id'>, durationMs?: number) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);

      const ttl = durationMs ?? (toast.organizeOp ? 14000 : 4500);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, ttl);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const performScan = useCallback(
    async (rootDir: string, silent = false, forceRefresh = false) => {
      if (scanInFlightRef.current) {
        rescanPendingRef.current = true;
        return;
      }

      scanInFlightRef.current = true;
      if (!silent) {
        setIsScanning(true);
      }

      try {
        const result = await window.kimp.scanWorkspace(rootDir, forceRefresh);
        setScanResult(result);
        setBootError(null);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to scan selected directory.';
        setBootError(msg);
        if (!silent) {
          pushToast({ tone: 'error', title: 'Workspace scan failed', detail: msg });
        }
      } finally {
        scanInFlightRef.current = false;
        if (!silent) {
          setIsScanning(false);
        }

        if (rescanPendingRef.current && activeRootRef.current) {
          rescanPendingRef.current = false;
          void performScan(activeRootRef.current, true, true);
        }
      }
    },
    [pushToast]
  );

  const openWorkspaceRoot = useCallback(
    async (rootDir: string, persist = true) => {
      activeRootRef.current = rootDir;
      setRoute({ kind: 'home' });
      setFilters({ search: '', designer: '', fileType: '', date: '' });
      setSavedSearchFilters(null);

      try {
        await performScan(rootDir, false);
        await window.kimp.startWatching(rootDir);
        setIsWatching(true);
        if (persist) {
          const updated = await window.kimp.updateSettings({ lastRootDir: rootDir });
          setSettings(updated);
        }
      } catch (err) {
        activeRootRef.current = null;
        setIsWatching(false);
        setScanResult(null);
        setBootError(
          err instanceof Error
            ? err.message
            : 'Could not open that folder. Please select an existing directory.'
        );
      }
    },
    [performScan]
  );

  // Boot: load settings and reopen last workspace if available
  useEffect(() => {
    let mounted = true;

    async function init() {
      if (typeof window.kimp === 'undefined') {
        setIsBooting(false);
        return;
      }

      try {
        const loaded = await window.kimp.getSettings();
        if (!mounted) return;
        setSettings(loaded);
        setViewMode(loaded.defaultViewMode);
        setLayout(loaded.defaultLayout);

        if (loaded.lastRootDir) {
          try {
            activeRootRef.current = loaded.lastRootDir;
            const res = await window.kimp.scanWorkspace(loaded.lastRootDir);
            if (!mounted) return;
            setScanResult(res);
            await window.kimp.startWatching(loaded.lastRootDir);
            if (mounted) setIsWatching(true);
          } catch {
            if (!mounted) return;
            activeRootRef.current = null;
            setScanResult(null);
            setBootError(
              `Previously opened folder could not be found: ${loaded.lastRootDir}`
            );
          }
        }
      } finally {
        if (mounted) setIsBooting(false);
      }
    }

    void init();

    return () => {
      mounted = false;
    };
  }, []);

  // Subscribe to chokidar live filesystem changes
  useEffect(() => {
    if (typeof window.kimp === 'undefined') return;
    return window.kimp.onWorkspaceChanged((payload) => {
      if (
        activeRootRef.current &&
        normalizePathKey(payload.rootDir) === normalizePathKey(activeRootRef.current)
      ) {
        void performScan(activeRootRef.current, true, true);
      }
    });
  }, [performScan]);

  // Derived hierarchy (hides files queued for 5s undo-able deletion immediately)
  const hierarchy = useMemo(() => {
    if (!scanResult) return null;
    if (pendingTrashPaths.size === 0) return buildWorkspaceHierarchy(scanResult);
    return buildWorkspaceHierarchy({
      ...scanResult,
      files: scanResult.files.filter((f) => !pendingTrashPaths.has(f.fullPath)),
      unmatchedFiles: scanResult.unmatchedFiles?.filter(
        (f) => !pendingTrashPaths.has(f.fullPath)
      ),
    });
  }, [scanResult, pendingTrashPaths]);

  const mainScrollRef = useRef<HTMLElement>(null);
  const routeKey = getRouteKey(route);

  // Return to top whenever the user navigates to a different page
  useEffect(() => {
    mainScrollRef.current?.scrollTo({ top: 0 });
  }, [routeKey]);

  const activeTemplate = useMemo(() => {
    return (
      settings.folderTemplates.find((t) => t.id === settings.activeTemplateId) ??
      settings.folderTemplates[0]
    );
  }, [settings]);

  // Resolve current entities from route
  const activeClient: ClientSummary | null = useMemo(() => {
    if (!hierarchy) return null;
    if (
      route.kind === 'client' ||
      route.kind === 'project' ||
      route.kind === 'date'
    ) {
      return hierarchy.clients.find((c) => c.id === route.clientId) ?? null;
    }
    if (route.kind === 'uncategorized' && route.clientId) {
      return hierarchy.clients.find((c) => c.id === route.clientId) ?? null;
    }
    if (route.kind === 'folder' && route.contextClientId) {
      return hierarchy.clients.find((c) => c.id === route.contextClientId) ?? null;
    }
    return null;
  }, [hierarchy, route]);

  const activeProject: ProjectSummary | null = useMemo(() => {
    if (!activeClient) return null;
    if (route.kind === 'project' || route.kind === 'date') {
      return activeClient.projects.find((p) => p.id === route.projectId) ?? null;
    }
    if (route.kind === 'uncategorized' && route.projectId) {
      return activeClient.projects.find((p) => p.id === route.projectId) ?? null;
    }
    if (route.kind === 'folder' && route.contextProjectId) {
      return activeClient.projects.find((p) => p.id === route.contextProjectId) ?? null;
    }
    return null;
  }, [activeClient, route]);

  const activeDateGroup: DateGroupSummary | null = useMemo(() => {
    if (!activeProject || route.kind !== 'date') return null;
    return activeProject.dates.find((d) => d.dateStr === route.dateStr) ?? null;
  }, [activeProject, route]);

  const activeFolder: ScannedFolder | null = useMemo(() => {
    if (!hierarchy || route.kind !== 'folder') return null;
    return hierarchy.folderMap.get(normalizePathKey(route.folderPath)) ?? null;
  }, [hierarchy, route]);

  // Gracefully fall back if a folder/date/project disappeared due to live disk edits
  useEffect(() => {
    if (!hierarchy) return;
    if (route.kind === 'client' && !activeClient) {
      setRoute({ kind: 'home' });
    } else if (route.kind === 'project' && (!activeClient || !activeProject)) {
      setRoute(activeClient ? { kind: 'client', clientId: activeClient.id } : { kind: 'home' });
    } else if (route.kind === 'date' && (!activeClient || !activeProject || !activeDateGroup)) {
      if (activeClient && activeProject) {
        setRoute({ kind: 'project', clientId: activeClient.id, projectId: activeProject.id });
      } else if (activeClient) {
        setRoute({ kind: 'client', clientId: activeClient.id });
      } else {
        setRoute({ kind: 'home' });
      }
    } else if (route.kind === 'uncategorized') {
      if (route.scope === 'project' && (!activeClient || !activeProject)) {
        setRoute(
          activeClient ? { kind: 'client', clientId: activeClient.id } : { kind: 'home' }
        );
      } else if (route.scope === 'client' && !activeClient) {
        setRoute({ kind: 'home' });
      }
    } else if (route.kind === 'folder' && !activeFolder) {
      if (activeClient && activeProject) {
        setRoute({ kind: 'project', clientId: activeClient.id, projectId: activeProject.id });
      } else if (activeClient) {
        setRoute({ kind: 'client', clientId: activeClient.id });
      } else {
        setRoute({ kind: 'home' });
      }
    }
  }, [hierarchy, route, activeClient, activeProject, activeDateGroup, activeFolder]);

  // Search / Filter results
  const filtersAreActive = hasActiveFilters(filters);
  const searchResults = useMemo(() => {
    if (!hierarchy || !scanResult || !filtersAreActive) return null;
    return searchWorkspace(hierarchy, scanResult.files, filters, settings.designerMappings);
  }, [hierarchy, scanResult, filtersAreActive, filters, settings.designerMappings]);

  // Build Breadcrumb trail
  const breadcrumbs: BreadcrumbItem[] = useMemo(() => {
    if (route.kind === 'home' && !filtersAreActive) {
      return [{ label: 'Home' }];
    }

    if (route.kind === 'settings') {
      return [{ label: 'Settings & Profiles' }];
    }

    if (filtersAreActive) {
      return [{ label: 'Filtered Results' }];
    }

    if (route.kind === 'clients') {
      return [{ label: 'All Clients' }];
    }

    const items: BreadcrumbItem[] = [];

    if (activeClient) {
      items.push({
        label: activeClient.name,
        onClick: () => setRoute({ kind: 'client', clientId: activeClient.id }),
      });
    }

    if (activeProject) {
      items.push({
        label: activeProject.name,
        onClick: () =>
          setRoute({
            kind: 'project',
            clientId: activeClient!.id,
            projectId: activeProject.id,
          }),
      });
    }

    if (activeDateGroup) {
      items.push({ label: activeDateGroup.dateStr });
    }

    if (route.kind === 'uncategorized') {
      items.push({ label: 'Uncategorized Files' });
    }

    if (route.kind === 'folder' && activeFolder && hierarchy) {
      // Append nested folder segments relative to context folder (or root)
      const baseDir = activeProject?.folderPath ?? activeClient?.folderPath ?? hierarchy.rootDir;
      const baseNorm = normalizePathKey(baseDir);
      const targetNorm = normalizePathKey(activeFolder.fullPath);

      if (targetNorm.startsWith(`${baseNorm}/`)) {
        const tail = activeFolder.fullPath
          .slice(baseDir.replace(/[\\/]+$/, '').length + 1)
          .split(/[\\/]/)
          .filter(Boolean);
        let running = baseDir.replace(/[\\/]+$/, '');
        const sep = baseDir.includes('\\') ? '\\' : '/';
        tail.forEach((seg, idx) => {
          running = `${running}${sep}${seg}`;
          const capturedPath = running;
          items.push({
            label: seg,
            onClick:
              idx < tail.length - 1
                ? () =>
                    setRoute({
                      kind: 'folder',
                      folderPath: capturedPath,
                      contextClientId: route.contextClientId,
                      contextProjectId: route.contextProjectId,
                    })
                : undefined,
          });
        });
      } else {
        items.push({ label: activeFolder.name });
      }
    }

    return items;
  }, [
    route,
    filtersAreActive,
    activeClient,
    activeProject,
    activeDateGroup,
    activeFolder,
    hierarchy,
  ]);

  // Handlers
  const handleSelectRootFolder = async () => {
    const picked = await window.kimp.selectRootFolder();
    if (picked) {
      await openWorkspaceRoot(picked, true);
    }
  };

  const handleUpdateSettings = async (partial: Partial<AppSettings>) => {
    const updated = await window.kimp.updateSettings(partial);
    setSettings(updated);
    if (partial.defaultViewMode) setViewMode(partial.defaultViewMode);
    if (partial.defaultLayout) setLayout(partial.defaultLayout);
    pushToast({ tone: 'success', title: 'Settings saved' }, 2500);
  };

  const handleOpenFile = async (file: ScannedFile) => {
    const res = await window.kimp.openFile(file.fullPath);
    if (!res.ok) {
      pushToast({
        tone: 'error',
        title: `Could not open ${file.name}`,
        detail: res.error,
      });
    }
  };

  const handleRevealInExplorer = async (file: ScannedFile) => {
    await window.kimp.revealInExplorer(file.fullPath);
  };

  const handleOpenFolderInExplorer = async (folderPath: string) => {
    const res = await window.kimp.openFolderInExplorer(folderPath);
    if (!res.ok) {
      pushToast({
        tone: 'error',
        title: 'Could not open folder',
        detail: res.error,
      });
    }
  };

  const handleCopyFormattedNames = async (files: ScannedFile[]) => {
    const names = files.map((file) => {
      const lastDot = file.name.lastIndexOf('.');
      return lastDot > 0 ? file.name.slice(0, lastDot) : file.name;
    });
    const text = names.join('\n');
    await window.kimp.copyToClipboard(text);
    pushToast({
      tone: 'success',
      title:
        names.length === 1
          ? 'Copied filename to clipboard'
          : `Copied ${names.length} filenames to clipboard`,
      detail: names.length === 1 ? names[0] : undefined,
    });
  };

  const handleCopyPaths = async (paths: string[]) => {
    const text = paths.join('\n');
    await window.kimp.copyToClipboard(text);
    pushToast({
      tone: 'info',
      title:
        paths.length === 1
          ? 'Copied path to clipboard'
          : `Copied ${paths.length} paths to clipboard`,
      detail: paths.length === 1 ? paths[0] : undefined,
    });
  };

  const handleCopyPath = async (targetPath: string) => {
    await handleCopyPaths([targetPath]);
  };

  const handleCreateFolder = async (parentDir: string, folderName: string) => {
    const res = await window.kimp.createFolder(parentDir, folderName);
    if (activeRootRef.current) {
      await performScan(activeRootRef.current, true);
    }
    pushToast({
      tone: res.alreadyExisted ? 'info' : 'success',
      title: res.alreadyExisted
        ? `Folder "${res.name}" already exists`
        : `Created folder "${res.name}"`,
    });
  };

  const handleCreateTemplateFolders = async (parentDir: string) => {
    try {
      const res = await window.kimp.createTemplateFolders(
        parentDir,
        activeTemplate.folders
      );
      if (activeRootRef.current) {
        await performScan(activeRootRef.current, true);
      }
      if (res.created.length === 0) {
        pushToast({
          tone: 'info',
          title: 'All standard project folders already exist',
          detail: res.existed.join(', '),
        });
      } else {
        pushToast({
          tone: 'success',
          title: `Created ${res.created.length} standard ${
            res.created.length === 1 ? 'folder' : 'folders'
          }`,
          detail: res.created.join(', '),
        });
      }
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Failed to create template folders',
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleOrganizeByFileType = async (directory: string) => {
    try {
      const result = await window.kimp.organizeByFileType(directory);
      if (activeRootRef.current) {
        await performScan(activeRootRef.current, true);
      }

      if (result.moves.length === 0) {
        pushToast({
          tone: 'info',
          title: 'No loose files to organize in this folder',
        });
        return;
      }

      const folders = Object.keys(result.folderCounts).sort();
      const folderPhrase =
        folders.length === 1
          ? `${folders[0]} folder`
          : folders.length === 2
            ? `${folders[0]} and ${folders[1]} folders`
            : `${folders.slice(0, -1).join(', ')}, and ${folders[folders.length - 1]} folders`;

      const detailParts: string[] = [];
      if (result.collisionCount > 0) {
        detailParts.push(
          `${result.collisionCount} name ${
            result.collisionCount === 1 ? 'collision' : 'collisions'
          } safely suffixed`
        );
      }

      pushToast({
        tone: 'success',
        title: `Organized ${result.moves.length} ${
          result.moves.length === 1 ? 'file' : 'files'
        } into ${folderPhrase}`,
        detail: detailParts.length > 0 ? detailParts.join(' · ') : undefined,
        organizeOp: result,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Organize by File Type failed',
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleUndoOrganize = async (toastId: string, operation: OrganizeResult) => {
    dismissToast(toastId);
    try {
      const undoRes = await window.kimp.undoOrganize(operation);
      if (activeRootRef.current) {
        await performScan(activeRootRef.current, true);
      }
      pushToast({
        tone: 'success',
        title: `Restored ${undoRes.restoredCount} ${
          undoRes.restoredCount === 1 ? 'file' : 'files'
        }`,
        detail:
          undoRes.removedFolders.length > 0
            ? `Cleaned up ${undoRes.removedFolders.length} empty ${
                undoRes.removedFolders.length === 1 ? 'folder' : 'folders'
              }`
            : undefined,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Undo failed',
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleApplyNamingAssistant = async (items: RenameFileItemRequest[]) => {
    const res = await window.kimp.renameFilesWithAssistant(items);
    if (activeRootRef.current) {
      await performScan(activeRootRef.current, true);
    }
    pushToast({
      tone: 'success',
      title: `Formatted ${res.length} ${res.length === 1 ? 'asset' : 'assets'}`,
      detail: res.length === 1 ? res[0].newName : undefined,
    });
  };

  const handleCreateProject = async (request: CreateProjectRequest) => {
    const res = await window.kimp.createProject(request);
    if (activeRootRef.current) {
      await performScan(activeRootRef.current, true);
    }
    try {
      const latestSettings = await window.kimp.getSettings();
      setSettings(latestSettings);
    } catch {
      // Non-fatal
    }

    const reusedCount = res.levels.filter((l) => l.reused).length;
    const detailParts: string[] = [];
    if (reusedCount > 0) {
      detailParts.push(`Reused ${reusedCount} existing ${reusedCount === 1 ? 'folder' : 'folders'}`);
    }
    if (res.customSubfoldersCreated.length > 0) {
      detailParts.push(`Added: ${res.customSubfoldersCreated.join(', ')}`);
    }

    pushToast({
      tone: res.alreadyExisted ? 'info' : 'success',
      title: res.alreadyExisted
        ? `Opened existing project "${res.projectName}"`
        : `Created project "${res.projectName}"`,
      detail: detailParts.length > 0 ? detailParts.join(' · ') : res.projectPath,
    });

    const cId = res.clientName.toLowerCase();
    const pId = `${cId}::${res.projectName.toLowerCase()}`;
    setRoute({ kind: 'project', clientId: cId, projectId: pId });
  };

  const handleFileContextMenu = (
    e: React.MouseEvent,
    file: ScannedFile,
    selection?: FileContextSelection
  ) => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, file, selection });
  };

  const handleQueueMoveToTrash = useCallback(
    (files: ScannedFile[]) => {
      const paths = files.map((f) => f.fullPath).filter(Boolean);
      if (paths.length === 0) return;

      const toastId = `trash-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const countLabel = `${paths.length} ${paths.length === 1 ? 'file' : 'files'}`;

      // Immediately hide from UI list while undo window is active
      setPendingTrashPaths((prev) => {
        const next = new Set(prev);
        for (const p of paths) next.add(p);
        return next;
      });

      const clearPending = () => {
        setPendingTrashPaths((prev) => {
          const next = new Set(prev);
          for (const p of paths) next.delete(p);
          return next;
        });
      };

      const timer = window.setTimeout(async () => {
        try {
          const res = await window.kimp.moveFilesToTrash(paths);
          if (activeRootRef.current) {
            await performScan(activeRootRef.current, true);
          }
          clearPending();
          if (res.failed.length > 0) {
            pushToast({
              tone: 'error',
              title: `Failed to move ${res.failed.length} ${
                res.failed.length === 1 ? 'file' : 'files'
              } to Recycle Bin`,
              detail: res.failed[0].error,
            });
          }
        } catch (err) {
          clearPending();
          pushToast({
            tone: 'error',
            title: 'Move to Recycle Bin failed',
            detail: err instanceof Error ? err.message : String(err),
          });
        }
      }, 5000);

      setToasts((prev) => [
        ...prev.slice(-3),
        {
          id: toastId,
          tone: 'info',
          title: `Moving ${countLabel} to Recycle Bin in 5s`,
          detail: paths.length === 1 ? files[0].name : undefined,
          onUndo: () => {
            window.clearTimeout(timer);
            clearPending();
            dismissToast(toastId);
            pushToast({
              tone: 'success',
              title: `Restored ${countLabel}`,
            });
          },
        },
      ]);

      window.setTimeout(() => {
        dismissToast(toastId);
      }, 5000);
    },
    [performScan, pushToast, dismissToast]
  );

  const canvaProjectIdSet = useMemo(
    () => new Set(settings.canvaProjectIds ?? []),
    [settings.canvaProjectIds]
  );

  const handleToggleCanvaProject = useCallback(
    async (projectId: string) => {
      const current = settings.canvaProjectIds ?? [];
      const exists = current.includes(projectId);
      const next = exists
        ? current.filter((id) => id !== projectId)
        : [...current, projectId];

      setSettings((prev) => ({ ...prev, canvaProjectIds: next }));
      try {
        const updated = await window.kimp.updateSettings({ canvaProjectIds: next });
        setSettings(updated);
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Failed to save Canva label',
          detail: err instanceof Error ? err.message : String(err),
        });
      }
    },
    [settings.canvaProjectIds, pushToast]
  );

  const handleSelectZipFile = useCallback(async () => {
    if (typeof window.kimp === 'undefined') return;
    const selected = await window.kimp.selectZipFile();
    if (selected) {
      setImportZipPath(selected);
    }
  }, []);

  const handleImportZip = useCallback(
    async (
      request: ExtractZipRequest & { originalCanvaLink?: string; backupCanvaLink?: string }
    ) => {
      const { originalCanvaLink, backupCanvaLink, ...extractReq } = request;
      const res = await window.kimp.extractZipToProject(extractReq);

      if (originalCanvaLink || backupCanvaLink) {
        try {
          await window.kimp.saveCanvaLinks({
            projectDir: res.projectPath,
            originalLink: originalCanvaLink ?? '',
            backupLink: backupCanvaLink ?? '',
          });
        } catch {
          // Non-fatal
        }
      }

      if (res.isCanva) {
        const current = settings.canvaProjectIds ?? [];
        if (!current.includes(res.projectId)) {
          const next = [...current, res.projectId];
          setSettings((prev) => ({ ...prev, canvaProjectIds: next }));
          try {
            const updated = await window.kimp.updateSettings({ canvaProjectIds: next });
            setSettings(updated);
          } catch {
            // Non-fatal
          }
        }
      }

      if (activeRootRef.current) {
        await performScan(activeRootRef.current, false, true);
      }

      setFilters({ search: '', designer: '', fileType: '', date: '' });
      setRoute({
        kind: 'date',
        clientId: res.clientName.toLowerCase(),
        projectId: res.projectId,
        dateStr: res.dateStr,
      });

      pushToast({
        tone: 'success',
        title: `Imported ${res.extractedCount} ${res.extractedCount === 1 ? 'file' : 'files'} into ${res.projectName}`,
        detail: `${res.clientName} • ${res.isCanva ? 'Canva Project' : 'General Project'}`,
      });
    },
    [settings.canvaProjectIds, performScan, pushToast]
  );

  const allWorkspaceFiles = useMemo(
    () => [...(scanResult?.files ?? []), ...(scanResult?.unmatchedFiles ?? [])],
    [scanResult]
  );

  const handleProcessIncomingPaths = useCallback(
    async (paths: string[]) => {
      if (paths.length === 0 || !hierarchy) return;

      // Single ZIP file -> dedicated ZIP analyzer & extractor modal
      if (paths.length === 1 && paths[0].toLowerCase().endsWith('.zip')) {
        setImportZipPath(paths[0]);
        return;
      }

      try {
        const batch = analyzeDroppedFilesBatch(paths, hierarchy, allWorkspaceFiles);

        // Valid naming + all target project folders exist + no duplicates anywhere -> upload silently without dialog
        if (batch.canSilentAutoUpload && batch.autoUploadGroups.length > 0) {
          let totalUploaded = 0;
          let lastResult: {
            clientName: string;
            projectName: string;
            projectId: string;
            dateStr: string;
            isCanva: boolean;
          } | null = null;

          for (const group of batch.autoUploadGroups) {
            const res = await window.kimp.uploadFilesToProject({
              sourcePaths: group.sourcePaths,
              rootDir: hierarchy.rootDir,
              clientName: group.client.name,
              projectName: group.project.name,
              isCanva: group.isCanva,
              conflictAction: 'keep_both',
              targetProjectDir: group.project.folderPath,
            });
            totalUploaded += res.uploadedCount;
            lastResult = res;

            if (res.isCanva) {
              const current = settings.canvaProjectIds ?? [];
              if (!current.includes(res.projectId)) {
                const next = [...current, res.projectId];
                setSettings((prev) => ({ ...prev, canvaProjectIds: next }));
                void window.kimp.updateSettings({ canvaProjectIds: next }).catch(() => {});
              }
            }
          }

          if (activeRootRef.current) {
            await performScan(activeRootRef.current, false, true);
          }

          if (lastResult) {
            setFilters({ search: '', designer: '', fileType: '', date: '' });
            setRoute({
              kind: 'date',
              clientId: lastResult.clientName.toLowerCase(),
              projectId: lastResult.projectId,
              dateStr: lastResult.dateStr,
            });
          }

          pushToast({
            tone: 'success',
            title: `Uploaded ${totalUploaded} ${totalUploaded === 1 ? 'file' : 'files'} automatically`,
            detail:
              batch.autoUploadGroups.length === 1 && lastResult
                ? `${lastResult.clientName} • ${lastResult.projectName}`
                : `Added to ${batch.autoUploadGroups.length} matching projects`,
          });
          return;
        }

        // Otherwise open confirmation / assignment modal
        setUploadBatch(batch);
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Failed to process dropped files',
          detail: err instanceof Error ? err.message : String(err),
        });
      }
    },
    [hierarchy, allWorkspaceFiles, settings.canvaProjectIds, performScan, pushToast]
  );

  const handleSelectFilesToUpload = useCallback(async () => {
    if (typeof window.kimp === 'undefined') return;
    const selected = await window.kimp.selectFilesToUpload();
    if (selected.length > 0) {
      await handleProcessIncomingPaths(selected);
    }
  }, [handleProcessIncomingPaths]);

  const handleConfirmGlobalUpload = useCallback(
    async (request: UploadFilesRequest) => {
      const res = await window.kimp.uploadFilesToProject(request);

      if (res.isCanva) {
        const current = settings.canvaProjectIds ?? [];
        if (!current.includes(res.projectId)) {
          const next = [...current, res.projectId];
          setSettings((prev) => ({ ...prev, canvaProjectIds: next }));
          try {
            const updated = await window.kimp.updateSettings({ canvaProjectIds: next });
            setSettings(updated);
          } catch {
            // Non-fatal
          }
        }
      }

      if (activeRootRef.current) {
        await performScan(activeRootRef.current, false, true);
      }

      setFilters({ search: '', designer: '', fileType: '', date: '' });
      setRoute({
        kind: 'date',
        clientId: res.clientName.toLowerCase(),
        projectId: res.projectId,
        dateStr: res.dateStr,
      });

      pushToast({
        tone: 'success',
        title: `Uploaded ${res.uploadedCount} ${res.uploadedCount === 1 ? 'file' : 'files'} into ${res.projectName}`,
        detail: `${res.clientName}${request.subfolderName ? ` / ${request.subfolderName}` : ''}`,
      });
    },
    [settings.canvaProjectIds, performScan, pushToast]
  );

  // Global drag-and-drop listener so user can drop any file(s) or .zip anywhere in the app at any time
  useEffect(() => {
    if (!scanResult) return;
    let dragCounter = 0;

    const hasExternalFiles = (dt: DataTransfer | null): boolean => {
      if (!dt || isOutboundNativeDragActive()) return false;
      if (dt.files && dt.files.length > 0) return true;
      if (dt.types && Array.from(dt.types).includes('Files')) return true;
      return Boolean(dt.items && Array.from(dt.items).some((item) => item.kind === 'file'));
    };

    const onDragEnter = (e: DragEvent) => {
      if (!hasExternalFiles(e.dataTransfer)) return;
      dragCounter++;
      const files = Array.from(e.dataTransfer?.files ?? []);
      setDragHasOnlyZip(
        files.length > 0 && files.every((f) => f.name.toLowerCase().endsWith('.zip'))
      );
      setIsZipDragOver(true);
    };

    const onDragOver = (e: DragEvent) => {
      if (isOutboundNativeDragActive()) return;
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
    };

    const onDragLeave = () => {
      dragCounter = Math.max(0, dragCounter - 1);
      if (dragCounter === 0) {
        setIsZipDragOver(false);
        setDragHasOnlyZip(false);
      }
    };

    const onDrop = (e: DragEvent) => {
      dragCounter = 0;
      setIsZipDragOver(false);
      setDragHasOnlyZip(false);
      if (isOutboundNativeDragActive()) return;

      const files = Array.from(e.dataTransfer?.files ?? []);
      if (files.length === 0) return;

      e.preventDefault();
      e.stopPropagation();

      const directPaths: string[] = [];
      const virtualFiles: File[] = [];
      for (const f of files) {
        const p = window.kimp?.getPathForFile(f) ?? '';
        if (p.length > 0) {
          directPaths.push(p);
        } else {
          virtualFiles.push(f);
        }
      }

      if (virtualFiles.length > 0 && window.kimp?.stageDroppedFiles) {
        void (async () => {
          try {
            const payloads = await Promise.all(
              virtualFiles.map(async (f) => ({
                name: f.name,
                data: new Uint8Array(await f.arrayBuffer()),
              }))
            );
            const staged = await window.kimp.stageDroppedFiles(payloads);
            const allPaths = [...directPaths, ...staged];
            if (allPaths.length > 0) {
              await handleProcessIncomingPaths(allPaths);
            }
          } catch {
            pushToast({
              tone: 'error',
              title: 'Could not read dropped file',
              detail: 'Please extract the file first or use Upload Files in the top bar.',
            });
          }
        })();
      } else if (directPaths.length > 0) {
        void handleProcessIncomingPaths(directPaths);
      } else {
        pushToast({
          tone: 'error',
          title: 'Could not read dropped file path',
          detail: 'Please try using the Upload Files or Import ZIP button in the top bar.',
        });
      }
    };

    window.addEventListener('dragenter', onDragEnter, true);
    window.addEventListener('dragover', onDragOver, true);
    window.addEventListener('dragleave', onDragLeave, true);
    window.addEventListener('drop', onDrop, true);
    return () => {
      window.removeEventListener('dragenter', onDragEnter, true);
      window.removeEventListener('dragover', onDragOver, true);
      window.removeEventListener('dragleave', onDragLeave, true);
      window.removeEventListener('drop', onDrop, true);
    };
  }, [scanResult, handleProcessIncomingPaths, pushToast]);

  // Loading state
  if (isBooting) {
    return (
      <div className="flex h-full w-full flex-col overflow-hidden bg-[#eef3f2]">
        <TitleBar />
        <div className="min-h-0 flex-1 overflow-hidden px-3 pb-3">
          <div className="flex h-full w-full items-center justify-center rounded-[22px] bg-[#f8fbfa]">
            <div className="rounded-[12px] bg-white px-8 py-6 text-center">
              <p className="text-sm font-bold text-[#055949]">Loading workspace…</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Empty / Welcome Screen when no root folder is loaded
  if (!hierarchy) {
    return (
      <div className="flex h-full w-full flex-col overflow-hidden bg-[#eef3f2]">
        <TitleBar />
        <div className="min-h-0 flex-1 overflow-hidden px-3 pb-3">
          <div className="h-full w-full overflow-hidden rounded-[22px] bg-[#f8fbfa]">
            <WelcomeScreen
              recentDirs={settings.recentRootDirs}
              errorMessage={bootError}
              onSelectRootFolder={handleSelectRootFolder}
              onOpenRecentDir={(dir) => void openWorkspaceRoot(dir, true)}
            />
          </div>
        </div>
        <ToastContainer
          toasts={toasts}
          onDismiss={dismissToast}
          onUndoOrganize={handleUndoOrganize}
        />
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#eef3f2]">
      <TitleBar />
      <div className="flex min-h-0 flex-1 overflow-hidden">
      {/* Fixed Left Sidebar */}
      <Sidebar
        hierarchy={hierarchy}
        activeKind={route.kind}
        activeClientId={activeClient?.id}
        isWatching={isWatching}
        onGoHome={() => {
          setFilters({ search: '', designer: '', fileType: '', date: '' });
          setSavedSearchFilters(null);
          setRoute({ kind: 'home' });
        }}
        onGoAllClients={() => {
          setFilters({ search: '', designer: '', fileType: '', date: '' });
          setSavedSearchFilters(null);
          setRoute({ kind: 'clients' });
        }}
        onSelectClient={(client) => {
          setFilters({ search: '', designer: '', fileType: '', date: '' });
          setSavedSearchFilters(null);
          setRoute({ kind: 'client', clientId: client.id });
        }}
        onSelectRootFolder={handleSelectRootFolder}
        onOpenSettings={() => {
          setFilters({ search: '', designer: '', fileType: '', date: '' });
          setSavedSearchFilters(null);
          setRoute({ kind: 'settings' });
        }}
      />

      {/* Right Main Area — Rounded Floating Sheet */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden pb-3 pr-3">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[22px] bg-[#f8fbfa]">
        <TopBar
          breadcrumbs={breadcrumbs}
          hierarchy={hierarchy}
          filters={filters}
          designerMappings={settings.designerMappings}
          isScanning={isScanning}
          onChangeFilters={(next) => {
            if (route.kind === 'settings' && hasActiveFilters(next)) {
              setRoute({ kind: 'home' });
            }
            if (hasActiveFilters(next)) {
              setSavedSearchFilters(null);
            }
            setFilters(next);
          }}
          onBackToSearch={
            savedSearchFilters && !filtersAreActive
              ? () => {
                  setFilters(savedSearchFilters);
                  setSavedSearchFilters(null);
                }
              : undefined
          }
          onRefresh={() => {
            if (activeRootRef.current) {
              void performScan(activeRootRef.current, false, true);
            }
          }}
          onImportZip={() => void handleSelectZipFile()}
          onUploadFiles={() => void handleSelectFilesToUpload()}
        />

        {/* Scrollable Content Canvas */}
        <main ref={mainScrollRef} className="flex-1 overflow-y-auto px-7 pb-8 pt-2">
          <div key={filtersAreActive && searchResults ? 'search' : routeKey} className="page-transition">
          {route.kind === 'settings' ? (
            <SettingsView
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
            />
          ) : filtersAreActive && searchResults ? (
            <SearchResultsView
              clients={searchResults.clients}
              projects={searchResults.projects}
              files={searchResults.files}
              designerMappings={settings.designerMappings}
              layout={layout}
              onChangeLayout={setLayout}
              onSelectClient={(client) => {
                setSavedSearchFilters(filters);
                setFilters({ search: '', designer: '', fileType: '', date: '' });
                setRoute({ kind: 'client', clientId: client.id });
              }}
              onSelectProject={(clientName, project) => {
                setSavedSearchFilters(filters);
                setFilters({ search: '', designer: '', fileType: '', date: '' });
                setRoute({
                  kind: 'project',
                  clientId: clientName.toLowerCase(),
                  projectId: project.id,
                });
              }}
              onOpenFile={handleOpenFile}
              onFileContextMenu={handleFileContextMenu}
              onOpenNamingAssistant={(file) =>
                setNamingPayload({
                  sourcePaths: [file.fullPath],
                  targetDir: file.parentDir,
                  defaultClientName: file.parsed?.clientName,
                  defaultProjectName: file.parsed?.projectName,
                  isExternalDrop: false,
                })
              }
              onMoveToTrash={(files) => handleQueueMoveToTrash(files)}
            />
          ) : route.kind === 'home' ? (
            <HomeDashboard
              hierarchy={hierarchy}
              allFiles={scanResult?.files ?? []}
              designerMappings={settings.designerMappings}
              onSelectClient={(client) =>
                setRoute({ kind: 'client', clientId: client.id })
              }
              onSelectProject={(clientId, project) =>
                setRoute({
                  kind: 'project',
                  clientId,
                  projectId: project.id,
                })
              }
              onViewAllClients={() => setRoute({ kind: 'clients' })}
              onOpenRootUncategorized={() =>
                setRoute({ kind: 'uncategorized', scope: 'root' })
              }
              onFilterByFileType={(extUpper) =>
                setFilters({ search: '', designer: '', fileType: extUpper, date: '' })
              }
              onFilterByDesigner={(code) =>
                setFilters({ search: '', designer: code, fileType: '', date: '' })
              }
              onSelectRootFolder={handleSelectRootFolder}
              onOpenFolderInExplorer={handleOpenFolderInExplorer}
              onCreateProject={() =>
                setCreateProjectModal({ open: true, lockedClientName: null })
              }
            />
          ) : route.kind === 'clients' ? (
            <ClientGrid
              hierarchy={hierarchy}
              designerMappings={settings.designerMappings}
              onSelectClient={(client) =>
                setRoute({ kind: 'client', clientId: client.id })
              }
              onOpenUncategorized={() =>
                setRoute({ kind: 'uncategorized', scope: 'root' })
              }
              onSelectRootFolder={handleSelectRootFolder}
              onOpenFolderInExplorer={handleOpenFolderInExplorer}
              onOrganizeByFileType={handleOrganizeByFileType}
            />
          ) : route.kind === 'client' && activeClient ? (
            <ProjectGrid
              client={activeClient}
              hierarchy={hierarchy}
              designerMappings={settings.designerMappings}
              activeTemplate={activeTemplate}
              onSelectProject={(project) =>
                setRoute({
                  kind: 'project',
                  clientId: activeClient.id,
                  projectId: project.id,
                })
              }
              onSelectFolder={(folder) =>
                setRoute({
                  kind: 'folder',
                  folderPath: folder.fullPath,
                  contextClientId: activeClient.id,
                })
              }
              onOpenUncategorized={() =>
                setRoute({
                  kind: 'uncategorized',
                  scope: 'client',
                  clientId: activeClient.id,
                })
              }
              onOpenFolderInExplorer={handleOpenFolderInExplorer}
              onDropExternalFiles={(paths, targetDir, clientName) =>
                setNamingPayload({
                  sourcePaths: paths,
                  targetDir,
                  defaultClientName: clientName,
                  isExternalDrop: true,
                })
              }
              onNewFolder={(dir) => setNewFolderDir(dir)}
              onCreateProject={(clientName) =>
                setCreateProjectModal({ open: true, lockedClientName: clientName })
              }
              onCreateTemplateFolders={handleCreateTemplateFolders}
              onOrganizeByFileType={handleOrganizeByFileType}
              canvaProjectIds={canvaProjectIdSet}
            />
          ) : route.kind === 'project' && activeClient && activeProject ? (
            <DateGrid
              project={activeProject}
              hierarchy={hierarchy}
              designerMappings={settings.designerMappings}
              activeTemplate={activeTemplate}
              selectedDimension={dimensionFilter}
              onChangeDimension={setDimensionFilter}
              onSelectDate={(dateGroup) =>
                setRoute({
                  kind: 'date',
                  clientId: activeClient.id,
                  projectId: activeProject.id,
                  dateStr: dateGroup.dateStr,
                })
              }
              onSelectFolder={(folder) =>
                setRoute({
                  kind: 'folder',
                  folderPath: folder.fullPath,
                  contextClientId: activeClient.id,
                  contextProjectId: activeProject.id,
                })
              }
              onOpenUncategorized={() =>
                setRoute({
                  kind: 'uncategorized',
                  scope: 'project',
                  clientId: activeClient.id,
                  projectId: activeProject.id,
                })
              }
              onOpenFolderInExplorer={handleOpenFolderInExplorer}
              onCopyPath={handleCopyPath}
              onDropExternalFiles={(paths, targetDir, clientName, projectName) =>
                setNamingPayload({
                  sourcePaths: paths,
                  targetDir,
                  defaultClientName: clientName,
                  defaultProjectName: projectName,
                  isExternalDrop: true,
                })
              }
              onNewFolder={(dir) => setNewFolderDir(dir)}
              onCreateTemplateFolders={handleCreateTemplateFolders}
              onOrganizeByFileType={handleOrganizeByFileType}
              isCanvaLabeled={canvaProjectIdSet.has(activeProject.id)}
              onToggleCanvaProject={handleToggleCanvaProject}
              onOpenCanvaLinks={(proj) =>
                setCanvaLinksProject({ folderPath: proj.folderPath, name: proj.name })
              }
            />
          ) : route.kind === 'date' && activeProject && activeDateGroup ? (
            <FileBrowser
              project={activeProject}
              dateGroup={activeDateGroup}
              designerMappings={settings.designerMappings}
              viewMode={viewMode}
              layout={layout}
              selectedDimension={dimensionFilter}
              onChangeDimension={setDimensionFilter}
              onChangeViewMode={setViewMode}
              onChangeLayout={setLayout}
              onOpenFile={handleOpenFile}
              onContextMenu={handleFileContextMenu}
              onMoveToTrash={(files) => handleQueueMoveToTrash(files)}
            />
          ) : route.kind === 'folder' && activeFolder ? (
            <FolderView
              folder={activeFolder}
              hierarchy={hierarchy}
              designerMappings={settings.designerMappings}
              activeTemplate={activeTemplate}
              layout={layout}
              contextClientName={activeClient?.name}
              contextProjectName={activeProject?.name}
              onChangeLayout={setLayout}
              onSelectSubfolder={(sub) =>
                setRoute({
                  kind: 'folder',
                  folderPath: sub.fullPath,
                  contextClientId: route.contextClientId,
                  contextProjectId: route.contextProjectId,
                })
              }
              onOpenFolderInExplorer={handleOpenFolderInExplorer}
              onOpenFile={handleOpenFile}
              onFileContextMenu={handleFileContextMenu}
              onOpenNamingAssistant={(file) =>
                setNamingPayload({
                  sourcePaths: [file.fullPath],
                  targetDir: file.parentDir,
                  defaultClientName: activeClient?.name,
                  defaultProjectName: activeProject?.name,
                  isExternalDrop: false,
                })
              }
              onDropExternalFiles={(paths, targetDir, clientName, projectName) =>
                setNamingPayload({
                  sourcePaths: paths,
                  targetDir,
                  defaultClientName: clientName,
                  defaultProjectName: projectName,
                  isExternalDrop: true,
                })
              }
              onNewFolder={(dir) => setNewFolderDir(dir)}
              onCreateTemplateFolders={handleCreateTemplateFolders}
              onOrganizeByFileType={handleOrganizeByFileType}
              onMoveToTrash={(files) => handleQueueMoveToTrash(files)}
            />
          ) : route.kind === 'uncategorized' ? (
            <UncategorizedView
              title={
                route.scope === 'project' && activeProject
                  ? activeProject.name
                  : route.scope === 'client' && activeClient
                    ? activeClient.name
                    : hierarchy.rootName
              }
              files={
                route.scope === 'project' && activeProject
                  ? activeProject.uncategorizedFiles
                  : route.scope === 'client' && activeClient
                    ? activeClient.directUncategorizedFiles
                    : hierarchy.rootUncategorizedFiles
              }
              designerMappings={settings.designerMappings}
              layout={layout}
              onChangeLayout={setLayout}
              onOpenFile={handleOpenFile}
              onContextMenu={handleFileContextMenu}
              onOpenNamingAssistant={(file) =>
                setNamingPayload({
                  sourcePaths: [file.fullPath],
                  targetDir: file.parentDir,
                  defaultClientName: activeClient?.name,
                  defaultProjectName: activeProject?.name,
                  isExternalDrop: false,
                })
              }
              onBack={() => {
                if (route.scope === 'project' && activeClient && activeProject) {
                  setRoute({
                    kind: 'project',
                    clientId: activeClient.id,
                    projectId: activeProject.id,
                  });
                } else if (route.scope === 'client' && activeClient) {
                  setRoute({ kind: 'client', clientId: activeClient.id });
                } else {
                  setRoute({ kind: 'clients' });
                }
              }}
              onMoveToTrash={(files) => handleQueueMoveToTrash(files)}
            />
          ) : null}
          </div>
        </main>
        </div>
      </div>

      {/* Overlays */}
      <ContextMenu
        menu={contextMenu}
        onClose={() => setContextMenu(null)}
        onOpenFile={handleOpenFile}
        onRevealInExplorer={handleRevealInExplorer}
        onCopyFormattedName={handleCopyFormattedNames}
        onCopyFilePath={(files) => void handleCopyPaths(files.map((f) => f.fullPath))}
        onOpenNamingAssistant={(file) =>
          setNamingPayload({
            sourcePaths: [file.fullPath],
            targetDir: file.parentDir,
            defaultClientName: file.parsed?.clientName ?? activeClient?.name,
            defaultProjectName: file.parsed?.projectName ?? activeProject?.name,
            isExternalDrop: false,
          })
        }
        onMoveToTrash={(files) => handleQueueMoveToTrash(files)}
      />

      <NewFolderModal
        targetDir={newFolderDir}
        onClose={() => setNewFolderDir(null)}
        onCreate={handleCreateFolder}
      />

      <CreateProjectModal
        open={createProjectModal.open}
        rootDir={hierarchy.rootDir}
        existingClients={hierarchy.clients.map((c) => c.name)}
        clients={hierarchy.clients}
        lockedClientName={createProjectModal.lockedClientName}
        activeTemplate={activeTemplate}
        onClose={() => setCreateProjectModal({ open: false, lockedClientName: null })}
        onCreate={handleCreateProject}
        onNavigateToProject={(clientId, project) => {
          setFilters({ search: '', designer: '', fileType: '', date: '' });
          setRoute({ kind: 'project', clientId, projectId: project.id });
        }}
      />

      <ImportZipModal
        open={Boolean(importZipPath)}
        zipPath={importZipPath}
        rootDir={hierarchy.rootDir}
        existingClients={hierarchy.clients.map((c) => c.name)}
        workspaceFiles={allWorkspaceFiles}
        onClose={() => setImportZipPath(null)}
        onImport={handleImportZip}
      />

      <GlobalFileUploadModal
        open={Boolean(uploadBatch)}
        batch={uploadBatch}
        hierarchy={hierarchy}
        activeTemplate={activeTemplate}
        defaultClientName={activeClient?.name}
        defaultProjectName={activeProject?.name}
        defaultSubfolder={activeFolder?.name}
        onClose={() => setUploadBatch(null)}
        onUpload={handleConfirmGlobalUpload}
      />

      <CanvaLinksModal
        open={Boolean(canvaLinksProject)}
        projectDir={canvaLinksProject?.folderPath ?? null}
        projectName={canvaLinksProject?.name ?? ''}
        onClose={() => setCanvaLinksProject(null)}
        onSaved={() => {
          pushToast({
            tone: 'success',
            title: 'Saved Canva links',
            detail: 'Created/updated canva-links.txt in project folder',
          });
        }}
      />

      {isZipDragOver && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#055949]/20 backdrop-blur-[2px]">
          <div className="flex flex-col items-center gap-3 rounded-[20px] border-2 border-dashed border-[#1a9383] bg-white/95 px-10 py-8 text-center shadow-2xl">
            <div className="flex h-14 w-14 items-center justify-center rounded-[16px] bg-[#e2f2ef] text-[#055949]">
              {dragHasOnlyZip ? (
                <FileArchive className="h-7 w-7" />
              ) : (
                <Upload className="h-7 w-7" />
              )}
            </div>
            <div>
              <p className="text-base font-extrabold text-[#055949]">
                {dragHasOnlyZip ? 'Drop ZIP archive to import' : 'Drop files anywhere to upload'}
              </p>
              <p className="mt-1 text-xs font-medium text-[#5c726f]">
                {dragHasOnlyZip
                  ? 'Files will be analyzed for client, project, and Canva detection'
                  : 'Matching filenames auto-upload directly; others let you assign client, project & subfolder'}
              </p>
            </div>
          </div>
        </div>
      )}

      <NamingAssistantModal
        payload={namingPayload}
        hierarchy={hierarchy}
        designerMappings={settings.designerMappings}
        onClose={() => setNamingPayload(null)}
        onApply={handleApplyNamingAssistant}
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={dismissToast}
        onUndoOrganize={handleUndoOrganize}
      />

      <UpdateBanner />
      </div>
    </div>
  );
};

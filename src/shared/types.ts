export const SUPPORTED_EXTENSIONS = [
  'ai',
  'psd',
  'jpg',
  'jpeg',
  'png',
  'prproj',
  'aep',
  'pdf',
  'webp',
  'gif',
  'fig',
  'zip',
  'svg',
  'eps',
  'indd',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'pps',
  'ppsx',
  'rtf',
  'mp4',
  'mov',
  'webm',
  'mkv',
  'avi',
  'mp3',
  'wav',
] as const;

export type SupportedExtension = (typeof SUPPORTED_EXTENSIONS)[number];

export const IMAGE_PREVIEW_EXTENSIONS = [
  'jpg',
  'jpeg',
  'png',
  'webp',
  'gif',
  'svg',
  'pdf',
  'ai',
  'psd',
  'fig',
] as const;

export interface ParsedFileMetadata {
  clientName: string;
  projectName: string;
  dimensions: string | null; // e.g. "1080x1350px", "8.5x11in", "4x8ft"
  designerCode: string;
  dateStr: string; // e.g. "03-Dec-2026"
  dateTimestamp: number; // UTC ms for sorting
  version: number | null;
  revision: number | null;
  versionLabel: string | null; // e.g. "Version 01" or null
  revisionLabel: string | null; // e.g. "Revision 01" or null
  extension: string; // lowercase e.g. "ai"
  extensionUpper: string; // uppercase e.g. "AI"
  isMockup?: boolean; // true if filename ends with or has mockup/preview after date
  isCanva?: boolean; // true if inside a Canva folder or Canva-style page/rev prefix
}

export interface ScannedFile {
  id: string;
  name: string;
  fullPath: string;
  relativePath: string;
  parentDir: string;
  relativeParentDir: string;
  extension: string;
  extensionUpper: string;
  isSupportedExtension: boolean;
  isImagePreviewable: boolean;
  size: number;
  mtimeMs: number;
  birthtimeMs: number;
  parsed: ParsedFileMetadata | null;
}

export interface ScannedFolder {
  name: string;
  fullPath: string;
  relativePath: string;
  parentDir: string;
  relativeParentDir: string;
  mtimeMs: number;
  directFileCount: number;
  directSubfolderCount: number;
  totalFileCount: number;
  isUserCreated?: boolean;
}

export interface UserCreatedProjectRecord {
  clientName: string;
  projectName: string;
  folderPath: string;
  dateStr: string; // DD-Mmm-YYYY
  createdAt: number;
}

export interface WorkspaceScanResult {
  rootDir: string;
  rootName: string;
  scannedAt: number;
  files: ScannedFile[];
  unmatchedFiles?: ScannedFile[];
  folders: ScannedFolder[];
  userCreatedProjects?: UserCreatedProjectRecord[];
  totalScannedFiles: number;
  ignoredFileCount: number;
}

export interface ScanProgressPayload {
  rootDir: string;
  scannedFiles: number;
  validFiles: number;
  currentFolder: string;
}

export interface FolderTemplate {
  id: string;
  name: string;
  folders: string[];
}

export interface AppSettings {
  lastRootDir: string | null;
  recentRootDirs: string[];
  designerMappings: Record<string, string>;
  folderTemplates: FolderTemplate[];
  activeTemplateId: string;
  defaultViewMode: 'grouped' | 'flat';
  defaultLayout: 'grid' | 'list';
  userCreatedFolders?: string[];
  userCreatedProjects?: UserCreatedProjectRecord[];
  canvaProjectIds?: string[];
}

export interface OrganizeMoveItem {
  from: string;
  to: string;
  extension: string;
  wasCollisionRenamed: boolean;
}

export interface OrganizeResult {
  id: string;
  directory: string;
  moves: OrganizeMoveItem[];
  createdFolders: string[];
  folderCounts: Record<string, number>;
  collisionCount: number;
  skippedCount: number;
}

export interface UndoOrganizeResult {
  restoredCount: number;
  removedFolders: string[];
  skippedCount: number;
}

export interface RenameFileItemRequest {
  sourcePath: string;
  targetDir: string;
  clientName: string;
  projectName: string;
  dimensions?: string | null;
  designerCode: string;
  dateStr: string;
  version: number | null;
  revision: number | null;
  additionalText?: string | null;
  mode: 'rename' | 'move' | 'copy';
}

export interface RenameFileItemResult {
  sourcePath: string;
  newPath: string;
  newName: string;
}

export interface DuplicateBumpResult {
  sourcePath: string;
  newPath: string;
  newName: string;
  version: number;
  revision: number;
  dateStr: string;
}

export interface CreateFolderResult {
  fullPath: string;
  name: string;
  alreadyExisted: boolean;
}

export interface CreateTemplateFoldersResult {
  directory: string;
  created: string[];
  existed: string[];
}

export interface CreateProjectRequest {
  rootDir: string;
  clientName: string;
  projectName: string;
  dateStr?: string; // DD-Mmm-YYYY (defaults to today)
  customSubfolders?: string[];
}

export interface ResolvedHierarchyLevel {
  level: 'year' | 'month' | 'date' | 'client' | 'project';
  name: string;
  fullPath: string;
  reused: boolean;
}

export interface CreateProjectPreviewResult {
  dateStr: string;
  levels: ResolvedHierarchyLevel[];
  projectPath: string;
  alreadyExisted: boolean;
}

export interface CreateProjectResult {
  clientName: string;
  projectName: string;
  dateStr: string;
  projectPath: string;
  levels: ResolvedHierarchyLevel[];
  createdPaths: string[];
  customSubfoldersCreated: string[];
  alreadyExisted: boolean;
}

export interface MoveToTrashResult {
  trashedPaths: string[];
  failed: Array<{ path: string; error: string }>;
}

export type ZipProjectMode = 'auto' | 'general' | 'canva';
export type ZipConflictAction = 'keep_both' | 'overwrite' | 'bump';

export interface ZipAnalysisResult {
  zipPath: string;
  zipName: string;
  totalFiles: number;
  supportedFiles: number;
  parsedFilesCount: number;
  extensions: string[];
  sampleFiles: string[];
  fileNames: string[];
  detectedType: 'general' | 'canva';
  detectionReasons: string[];
  detectedClientName: string;
  matchedExistingClient: string | null;
  detectedProjectName: string;
  detectedDateStr: string;
}

export interface ExtractZipRequest {
  zipPath: string;
  rootDir: string;
  clientName: string;
  projectName: string;
  dateStr?: string;
  isCanva: boolean;
  conflictAction?: ZipConflictAction;
}

export interface ExtractZipResult {
  clientName: string;
  projectName: string;
  projectId: string;
  dateStr: string;
  projectPath: string;
  extractedCount: number;
  skippedCount: number;
  isCanva: boolean;
  createdPaths: string[];
}

export interface UploadFilesRequest {
  sourcePaths: string[];
  rootDir: string;
  clientName: string;
  projectName: string;
  dateStr?: string;
  subfolderName?: string;
  isCanva?: boolean;
  conflictAction?: ZipConflictAction;
  targetProjectDir?: string;
  applyStandardNaming?: {
    designerCode: string;
    dimensions?: string | null;
    version: number | null;
    revision: number | null;
  };
}

export interface UploadFilesResult {
  clientName: string;
  projectName: string;
  projectId: string;
  dateStr: string;
  projectPath: string;
  targetDir: string;
  uploadedCount: number;
  skippedCount: number;
  isCanva: boolean;
  createdPaths: string[];
}

export interface CanvaLinksRecord {
  projectDir: string;
  originalLink: string;
  backupLink: string;
  updatedAt?: string;
}

export interface SaveCanvaLinksRequest {
  projectDir: string;
  originalLink: string;
  backupLink: string;
}

export interface ClientSummary {
  id: string;
  name: string;
  folderPath: string;
  hasPhysicalFolder: boolean;
  projectCount: number;
  totalFileCount: number;
  structuredFileCount: number;
  uncategorizedFileCount: number;
  lastModifiedMs: number;
  designers: string[];
  extensions: string[];
  projects: ProjectSummary[];
  customSubfolders: ScannedFolder[];
  directUncategorizedFiles: ScannedFile[];
  allUncategorizedFiles: ScannedFile[];
}

export interface ProjectSummary {
  id: string;
  clientName: string;
  name: string;
  folderPath: string;
  hasDedicatedFolder: boolean;
  latestVersion: number | null;
  latestRevision: number | null;
  latestVersionLabel: string;
  designers: string[];
  extensions: string[];
  dimensionsList: string[];
  earliestDateStr: string;
  latestDateStr: string;
  earliestDateMs: number;
  latestDateMs: number;
  dateRangeLabel: string;
  totalFileCount: number;
  lastModifiedMs: number;
  dates: DateGroupSummary[];
  customSubfolders: ScannedFolder[];
  uncategorizedFiles: ScannedFile[];
  allFiles: ScannedFile[];
  isCanva: boolean;
}

export interface DateGroupSummary {
  id: string;
  dateStr: string;
  dateTimestamp: number;
  fileCount: number;
  highestVersion: number | null;
  highestRevision: number | null;
  highestLabel: string;
  designers: string[];
  extensions: string[];
  dimensionsList: string[];
  versions: VersionGroup[];
  files: ScannedFile[];
}

export interface RevisionGroup {
  revision: number | null;
  label: string; // "Revision 01" or "Base"
  shortLabel: string; // "R1" or "Base"
  files: ScannedFile[];
}

export interface VersionGroup {
  version: number | null;
  label: string; // "Version 01" or "Standard / Unversioned"
  shortLabel: string; // "V1" or "Standard"
  revisions: RevisionGroup[];
  files: ScannedFile[];
}

export interface WorkspaceHierarchy {
  rootDir: string;
  rootName: string;
  clients: ClientSummary[];
  rootUncategorizedFiles: ScannedFile[];
  allDesigners: string[];
  allExtensions: string[];
  allDates: Array<{ dateStr: string; dateTimestamp: number }>;
  totalFileCount: number;
  totalStructuredFiles: number;
  totalUncategorizedFiles: number;
  folderMap: Map<string, ScannedFolder>;
  filesByParentDir: Map<string, ScannedFile[]>;
  unmatchedFilesByParentDir?: Map<string, ScannedFile[]>;
  subfoldersByParentDir: Map<string, ScannedFolder[]>;
}

export interface FilterState {
  search: string;
  designer: string; // '' = all
  fileType: string; // '' = all (uppercase e.g. 'AI')
  date: string; // '' = all (e.g. '03-Dec-2026')
}

export interface KimpApi {
  selectRootFolder: () => Promise<string | null>;
  scanWorkspace: (rootDir: string, forceRefresh?: boolean) => Promise<WorkspaceScanResult>;
  onScanProgress: (callback: (payload: ScanProgressPayload) => void) => () => void;
  startWatching: (rootDir: string) => Promise<void>;
  stopWatching: () => Promise<void>;
  onWorkspaceChanged: (callback: (payload: { rootDir: string; event: string; changedPath: string }) => void) => () => void;

  getSettings: () => Promise<AppSettings>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>;

  openFile: (filePath: string) => Promise<{ ok: boolean; error?: string }>;
  revealInExplorer: (targetPath: string) => Promise<void>;
  openFolderInExplorer: (folderPath: string) => Promise<{ ok: boolean; error?: string }>;
  copyToClipboard: (text: string) => Promise<void>;

  createFolder: (parentDir: string, folderName: string) => Promise<CreateFolderResult>;
  createTemplateFolders: (parentDir: string, folderNames: string[]) => Promise<CreateTemplateFoldersResult>;
  previewCreateProject: (request: CreateProjectRequest) => Promise<CreateProjectPreviewResult>;
  createProject: (request: CreateProjectRequest) => Promise<CreateProjectResult>;
  duplicateAndBump: (filePath: string, bumpType: 'revision' | 'version') => Promise<DuplicateBumpResult>;
  renameFilesWithAssistant: (items: RenameFileItemRequest[]) => Promise<RenameFileItemResult[]>;

  organizeByFileType: (directory: string) => Promise<OrganizeResult>;
  undoOrganize: (operation: OrganizeResult) => Promise<UndoOrganizeResult>;
  moveFilesToTrash: (filePaths: string[]) => Promise<MoveToTrashResult>;

  selectZipFile: () => Promise<string | null>;
  analyzeZipFile: (zipPath: string, existingClients: string[]) => Promise<ZipAnalysisResult>;
  extractZipToProject: (request: ExtractZipRequest) => Promise<ExtractZipResult>;
  selectFilesToUpload: () => Promise<string[]>;
  stageDroppedFiles: (files: Array<{ name: string; data: Uint8Array }>) => Promise<string[]>;
  uploadFilesToProject: (request: UploadFilesRequest) => Promise<UploadFilesResult>;
  getCanvaLinks: (projectDir: string) => Promise<CanvaLinksRecord | null>;
  saveCanvaLinks: (request: SaveCanvaLinksRequest) => Promise<CanvaLinksRecord>;

  getPathForFile: (file: File) => string;
  getMediaUrl: (filePath: string, mtimeMs?: number, thumb?: boolean) => string;
  startNativeFileDrag: (payload: { filePaths: string[]; iconDataUrl: string }) => void;

  windowMinimize: () => Promise<void>;
  windowToggleMaximize: () => Promise<boolean>;
  windowIsMaximized: () => Promise<boolean>;
  windowClose: () => Promise<void>;
  onWindowMaximizedChanged: (callback: (isMaximized: boolean) => void) => () => void;

  getUpdateStatus: () => Promise<AppUpdateStatus>;
  checkForUpdates: () => Promise<AppUpdateStatus>;
  installUpdate: () => Promise<void>;
  onUpdateStatus: (callback: (status: AppUpdateStatus) => void) => () => void;
}

export type AppUpdateStatus =
  | { state: 'idle'; currentVersion: string }
  | { state: 'checking'; currentVersion: string }
  | { state: 'available'; currentVersion: string; version: string }
  | { state: 'downloading'; currentVersion: string; version: string; percent: number }
  | { state: 'downloaded'; currentVersion: string; version: string }
  | { state: 'not-available'; currentVersion: string }
  | { state: 'unavailable-dev'; currentVersion: string }
  | { state: 'error'; currentVersion: string; message: string };

declare global {
  interface Window {
    kimp: KimpApi;
  }
}

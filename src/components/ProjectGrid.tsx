import React, { useEffect, useMemo, useState } from 'react';
import {
  Folder,
  FolderPlus,
  ExternalLink,
  Calendar,
} from 'lucide-react';
import { CanvaIcon } from './CanvaIcon';
import {
  ClientSummary,
  FolderTemplate,
  ProjectSummary,
  ScannedFolder,
  WorkspaceHierarchy,
} from '../shared/types';
import { getLooseOrganizableFiles } from '../shared/hierarchy';
import { isOutboundNativeDragActive } from '../utils/nativeDrag';
import { DesignerBadge, Tooltip } from './Tooltip';
import { FormatChip } from './FormatTile';
import { DropOverlay, FolderActionsBar } from './FolderActionsBar';

interface ProjectGridProps {
  client: ClientSummary;
  hierarchy: WorkspaceHierarchy;
  designerMappings: Record<string, string>;
  activeTemplate: FolderTemplate;
  onSelectProject: (project: ProjectSummary) => void;
  onSelectFolder: (folder: ScannedFolder) => void;
  onOpenUncategorized: () => void;
  onOpenFolderInExplorer: (folderPath: string) => void;
  onDropExternalFiles: (filePaths: string[], targetDir: string, clientName: string) => void;
  onNewFolder: (targetDir: string) => void;
  onCreateProject: (clientName: string) => void;
  onCreateTemplateFolders: (targetDir: string) => void;
  onOrganizeByFileType: (targetDir: string) => void;
  canvaProjectIds: Set<string>;
}

export const ProjectGrid: React.FC<ProjectGridProps> = ({
  client,
  hierarchy,
  designerMappings,
  activeTemplate,
  onSelectProject,
  onSelectFolder,
  onOpenFolderInExplorer,
  onDropExternalFiles,
  onNewFolder,
  onCreateProject,
  onCreateTemplateFolders,
  onOrganizeByFileType,
  canvaProjectIds,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [projectFilter, setProjectFilter] = useState<'all' | 'canva' | 'video' | 'regular'>('all');
  const looseFiles = getLooseOrganizableFiles(hierarchy, client.folderPath);

  useEffect(() => {
    setProjectFilter('all');
  }, [client.id]);

  const { canvaCount, videoCount, regularCount, visibleProjects } = useMemo(() => {
    let canva = 0;
    let video = 0;
    let regular = 0;
    const filtered: ProjectSummary[] = [];

    for (const p of client.projects) {
      const isCanva = p.isCanva || canvaProjectIds.has(p.id);
      const isVideo =
        p.extensions.includes('MP4') || p.allFiles.some((f) => f.extension.toLowerCase() === 'mp4');
      if (isCanva) canva++;
      else if (isVideo) video++;
      else regular++;

      if (
        projectFilter === 'all' ||
        (projectFilter === 'canva' && isCanva) ||
        (projectFilter === 'video' && isVideo) ||
        (projectFilter === 'regular' && !isCanva && !isVideo)
      ) {
        filtered.push(p);
      }
    }

    return { canvaCount: canva, videoCount: video, regularCount: regular, visibleProjects: filtered };
  }, [client.projects, canvaProjectIds, projectFilter]);

  useEffect(() => {
    if (canvaCount === 0 && projectFilter !== 'all') {
      setProjectFilter('all');
    }
  }, [canvaCount, projectFilter]);

  const handleDragOver = (e: React.DragEvent) => {
    if (isOutboundNativeDragActive()) return;
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (!isDragging) setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget === e.target) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    if (isOutboundNativeDragActive()) {
      setIsDragging(false);
      return;
    }
    e.preventDefault();
    setIsDragging(false);
    const dropped = Array.from(e.dataTransfer.files);
    const paths = dropped
      .map((f) => (typeof window.kimp !== 'undefined' ? window.kimp.getPathForFile(f) : ''))
      .filter(Boolean);
    if (paths.length > 0) {
      onDropExternalFiles(paths, client.folderPath, client.name);
    }
  };

  return (
    <div
      className="relative min-h-full space-y-8"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <DropOverlay
        visible={isDragging}
        title={`Import & Rename into ${client.name}`}
        subtitle="Drop files here to launch the Smart Naming Assistant with auto-suggested versions."
      />

      {/* Client Header + Folder Tools */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0d211e]">
            {client.name}
          </h1>
          <p className="mt-1 text-sm text-[#5d6b69]">
            <span className="font-bold tabular-nums text-[#055949]">
              {client.projectCount}
            </span>{' '}
            {client.projectCount === 1 ? 'project' : 'projects'} ·{' '}
            <span className="font-bold tabular-nums text-[#055949]">
              {client.totalFileCount}
            </span>{' '}
            {client.totalFileCount === 1 ? 'file' : 'files'}
            {client.customSubfolders.length > 0 && (
              <>
                {' '}
                ·{' '}
                <span className="font-bold tabular-nums text-[#4c5f5c]">
                  {client.customSubfolders.length} custom{' '}
                  {client.customSubfolders.length === 1 ? 'folder' : 'folders'}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onCreateProject(client.name)}
            className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[#1a9383] px-3.5 text-xs font-bold text-white transition-colors hover:bg-[#26a69a]"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            Create Project
          </button>

          <FolderActionsBar
            directory={client.folderPath}
            looseFiles={looseFiles}
            activeTemplate={activeTemplate}
            onNewFolder={onNewFolder}
            onCreateTemplateFolders={onCreateTemplateFolders}
            onOrganizeByFileType={onOrganizeByFileType}
            onOpenInExplorer={onOpenFolderInExplorer}
          />
        </div>
      </div>

      {/* Level 2: Project Cards */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(canvaCount > 0 || videoCount > 0) && (
              <div className="inline-flex items-center gap-1 rounded-[10px] bg-[#e8eded] p-1">
                <button
                  type="button"
                  onClick={() => setProjectFilter('all')}
                  className={`inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-xs font-bold transition-colors ${
                    projectFilter === 'all'
                      ? 'bg-[#1a9383] text-white'
                      : 'text-[#4c5f5c] hover:bg-white'
                  }`}
                >
                  All
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                      projectFilter === 'all'
                        ? 'bg-white/20 text-white'
                        : 'bg-[#dce4e4] text-[#4c5f5c]'
                    }`}
                  >
                    {client.projects.length}
                  </span>
                </button>

                {canvaCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setProjectFilter('canva')}
                    className={`inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-xs font-bold transition-colors ${
                      projectFilter === 'canva'
                        ? 'bg-[#7d2ae8] text-white'
                        : 'text-[#6a24c7] hover:bg-[#f1e8fd]'
                    }`}
                  >
                    <CanvaIcon className="h-3.5 w-3.5" />
                    Canva Projects
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                        projectFilter === 'canva'
                          ? 'bg-white/20 text-white'
                          : 'bg-[#f1e8fd] text-[#6a24c7]'
                      }`}
                    >
                      {canvaCount}
                    </span>
                  </button>
                )}

                {videoCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setProjectFilter('video')}
                    className={`inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-xs font-bold transition-colors ${
                      projectFilter === 'video'
                        ? 'bg-[#055949] text-white'
                        : 'text-[#4c5f5c] hover:bg-white/70 hover:text-[#055949]'
                    }`}
                  >
                    Video Projects
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                        projectFilter === 'video'
                          ? 'bg-white/20 text-white'
                          : 'bg-[#dce6e4] text-[#4c5f5c]'
                      }`}
                    >
                      {videoCount}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setProjectFilter('regular')}
                  className={`inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-xs font-bold transition-colors ${
                    projectFilter === 'regular'
                      ? 'bg-[#055949] text-white'
                      : 'text-[#4c5f5c] hover:bg-white'
                  }`}
                >
                  Other Projects
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                      projectFilter === 'regular'
                        ? 'bg-white/20 text-white'
                        : 'bg-[#dce4e4] text-[#4c5f5c]'
                    }`}
                  >
                    {regularCount}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>

        {visibleProjects.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visibleProjects.map((project) => {
              const isManualCanva = canvaProjectIds.has(project.id);
              const isCanvaProject = project.isCanva || isManualCanva;
              return (
              <div
                key={project.id}
                onClick={() => onSelectProject(project)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectProject(project);
                  }
                }}
                className="group flex cursor-pointer flex-col justify-between rounded-[12px] bg-white p-5 transition-colors duration-150 hover:bg-[#edf7f5]"
              >
                <div>
                  <div className="mb-3 flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center rounded-[8px] bg-[#e2f2ef] px-2.5 py-1 text-xs font-extrabold tabular-nums text-[#055949] transition-colors group-hover:bg-[#1a9383] group-hover:text-white">
                        {project.latestVersionLabel}
                      </span>
                      {isCanvaProject && (
                        <span className="inline-flex items-center gap-1 rounded-[8px] bg-[#f1e8fd] px-2 py-1 text-[11px] font-extrabold text-[#6a24c7]">
                          <CanvaIcon className="h-3.5 w-3.5" />
                          Canva
                        </span>
                      )}
                    </div>

                    <Tooltip label="Open project folder in Explorer">
                      <button
                        type="button"
                        aria-label={`Open ${project.name} in Explorer`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenFolderInExplorer(project.folderPath);
                        }}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#eef2f2] text-[#5d6b69] transition-colors hover:bg-[#1a9383] hover:text-white"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                    </Tooltip>
                  </div>

                  <h3
                    className="line-clamp-2 text-base font-extrabold leading-snug text-[#0d211e] group-hover:text-[#055949]"
                    title={project.name}
                  >
                    {project.name}
                  </h3>

                  {/* Date Range */}
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-medium text-[#5d6b69]">
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <Calendar className="h-3.5 w-3.5 text-[#1a9383]" />
                      {project.dateRangeLabel}
                    </span>
                  </div>
                </div>

                {/* Designers & Solid File-Type Chips */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[8px] bg-[#f4f6f6] px-3 py-2.5 transition-colors group-hover:bg-white">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {project.designers.map((code) => (
                      <DesignerBadge
                        key={code}
                        code={code}
                        fullName={designerMappings[code]}
                      />
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    {project.extensions.map((ext) => (
                      <FormatChip key={ext} extensionUpper={ext} />
                    ))}
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        ) : projectFilter !== 'all' ? (
          <div className="rounded-[12px] bg-white px-6 py-10 text-center">
            <p className="text-sm font-bold text-[#0d211e]">
              {projectFilter === 'canva'
                ? `No Canva projects found for ${client.name}`
                : projectFilter === 'video'
                  ? `No video projects found for ${client.name}`
                  : `No other projects found for ${client.name}`}
            </p>
            <p className="mt-1 text-xs text-[#5d6b69]">
              {projectFilter === 'canva'
                ? 'Click the palette icon on any project card to label it as a Canva project.'
                : 'All projects under this client are currently labeled or detected as Canva.'}
            </p>
            <button
              type="button"
              onClick={() => setProjectFilter('all')}
              className="mt-4 inline-flex items-center rounded-[8px] bg-[#1a9383] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#26a69a]"
            >
              Show All Projects
            </button>
          </div>
        ) : (
          <div className="rounded-[12px] bg-white px-6 py-10 text-center">
            <p className="text-sm font-bold text-[#0d211e]">
              No structured projects parsed for {client.name} yet
            </p>
            <p className="mt-1 text-xs text-[#5d6b69]">
              Drag files into this window or rename uncategorized files below to organize them into
              Project cards.
            </p>
          </div>
        )}
      </section>

      {/* Custom Subfolders Inside Client Directory */}
      {client.customSubfolders.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#5d6b69]">
            Custom Subfolders ({client.customSubfolders.length})
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {client.customSubfolders.map((folder) => (
              <div
                key={folder.fullPath}
                onClick={() => onSelectFolder(folder)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectFolder(folder);
                  }
                }}
                className="group flex cursor-pointer items-center justify-between gap-3 rounded-[12px] bg-white px-4 py-3.5 transition-colors hover:bg-[#edf7f5]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] bg-[#e2f2ef] text-[#055949] transition-colors group-hover:bg-[#1a9383] group-hover:text-white">
                    <Folder className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#0d211e]" title={folder.name}>
                      {folder.name}
                    </p>
                    <p className="text-[11px] font-medium tabular-nums text-[#a4a7aa]">
                      {folder.totalFileCount}{' '}
                      {folder.totalFileCount === 1 ? 'file' : 'files'}
                      {folder.directSubfolderCount > 0
                        ? ` · ${folder.directSubfolderCount} folders`
                        : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Open ${folder.name} in Explorer`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenFolderInExplorer(folder.fullPath);
                  }}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-[#eef2f2] text-[#5d6b69] opacity-0 transition-all hover:bg-[#1a9383] hover:text-white group-hover:opacity-100"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  Copy,
  Folder,
  ExternalLink,
} from './HugeIcons';
import { CanvaIcon } from './CanvaIcon';
import {
  DateGroupSummary,
  FolderTemplate,
  ProjectSummary,
  ScannedFolder,
  WorkspaceHierarchy,
} from '../shared/types';
import { formatHumanDate } from '../shared/parser';
import { getLooseOrganizableFiles } from '../shared/hierarchy';
import { isOutboundNativeDragActive } from '../utils/nativeDrag';
import { DesignerBadge } from './Tooltip';
import { FormatChip } from './FormatTile';
import { FolderActionsBar } from './FolderActionsBar';

const PREVIEW_IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png']);

interface DateCardProps {
  dateGroup: DateGroupSummary;
  isFirst: boolean;
  designerMappings: Record<string, string>;
  onSelectDate: (dateGroup: DateGroupSummary) => void;
}

const DateCard: React.FC<DateCardProps> = ({
  dateGroup,
  isFirst,
  designerMappings,
  onSelectDate,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const previewFile = useMemo(() => {
    return dateGroup.files.find((f) => PREVIEW_IMAGE_EXTS.has(f.extension.toLowerCase())) ?? null;
  }, [dateGroup.files]);

  const previewUrl =
    previewFile && !imgFailed && typeof window.kimp !== 'undefined'
      ? window.kimp.getMediaUrl(previewFile.fullPath, previewFile.mtimeMs, true)
      : '';

  return (
    <div
      onClick={() => onSelectDate(dateGroup)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelectDate(dateGroup);
        }
      }}
      className="group flex cursor-pointer flex-col justify-between rounded-[12px] bg-white p-5 transition-colors duration-150 hover:bg-[#edf7f5]"
    >
      <div>
        <div className="mb-4 flex items-center justify-between gap-2">
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-[10px] transition-colors ${
              isFirst
                ? 'bg-[#1a9383] text-white'
                : 'bg-[#e2f2ef] text-[#055949] group-hover:bg-[#1a9383] group-hover:text-white'
            }`}
          >
            <Folder className="h-5 w-5" />
          </div>
          <span className="rounded-[8px] bg-[#e2f2ef] px-2.5 py-1 text-xs font-extrabold tabular-nums text-[#055949]">
            Highest: {dateGroup.highestLabel}
          </span>
        </div>

        {previewUrl && (
          <div className="mb-3 h-28 w-full overflow-hidden rounded-[8px] bg-[#f4f6f6]">
            <img
              src={previewUrl}
              alt={previewFile?.name ?? 'Preview'}
              loading="lazy"
              decoding="async"
              draggable={false}
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
            />
          </div>
        )}

        <h3 className="text-lg font-extrabold tabular-nums text-[#0d211e] group-hover:text-[#055949]">
          {dateGroup.dateStr}
        </h3>
        <p className="mt-0.5 text-xs font-medium text-[#5d6b69]">
          {formatHumanDate(dateGroup.dateStr)}
        </p>

        <div className="mt-4 flex items-center justify-between rounded-[8px] bg-[#f4f6f6] px-3 py-2 transition-colors group-hover:bg-white">
          <span className="text-xs font-semibold text-[#5d6b69]">Files on date</span>
          <span className="text-base font-extrabold tabular-nums text-[#055949]">
            {dateGroup.fileCount}
          </span>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {dateGroup.designers.map((code) => (
            <DesignerBadge
              key={code}
              code={code}
              fullName={designerMappings[code]}
            />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {dateGroup.extensions.slice(0, 4).map((ext) => (
            <FormatChip key={ext} extensionUpper={ext} />
          ))}
        </div>
      </div>
    </div>
  );
};

interface DateGridProps {
  project: ProjectSummary;
  hierarchy: WorkspaceHierarchy;
  designerMappings: Record<string, string>;
  activeTemplate: FolderTemplate;
  selectedDimension: string;
  onChangeDimension: (dim: string) => void;
  onSelectDate: (dateGroup: DateGroupSummary) => void;
  onSelectFolder: (folder: ScannedFolder) => void;
  onOpenUncategorized: () => void;
  onOpenFolderInExplorer: (folderPath: string) => void;
  onCopyPath?: (folderPath: string) => void;
  onDropExternalFiles: (
    filePaths: string[],
    targetDir: string,
    clientName: string,
    projectName: string
  ) => void;
  onNewFolder: (targetDir: string) => void;
  onCreateTemplateFolders: (targetDir: string) => void;
  onOrganizeByFileType: (targetDir: string) => void;
  isCanvaLabeled: boolean;
  onToggleCanvaProject: (projectId: string) => void;
  onOpenCanvaLinks: (project: ProjectSummary) => void;
}

export const DateGrid: React.FC<DateGridProps> = ({
  project,
  hierarchy,
  designerMappings,
  activeTemplate,
  selectedDimension,
  onChangeDimension,
  onSelectDate,
  onSelectFolder,
  onOpenUncategorized,
  onOpenFolderInExplorer,
  onCopyPath,
  onDropExternalFiles,
  onNewFolder,
  onCreateTemplateFolders,
  onOrganizeByFileType,
  isCanvaLabeled,
  onToggleCanvaProject,
  onOpenCanvaLinks,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const looseFiles = getLooseOrganizableFiles(hierarchy, project.folderPath);

  const activeDim =
    selectedDimension && project.dimensionsList.includes(selectedDimension)
      ? selectedDimension
      : '';

  const visibleDates = useMemo(() => {
    if (!activeDim) return project.dates;
    return project.dates.filter((d) => d.dimensionsList.includes(activeDim));
  }, [project.dates, activeDim]);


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
      onDropExternalFiles(paths, project.folderPath, project.clientName, project.name);
    }
  };

  return (
    <div
      className="relative min-h-full space-y-8"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Project Header & Tools */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="rounded-[8px] bg-[#055949] px-2.5 py-1 text-xs font-extrabold tabular-nums text-white">
              {project.latestVersionLabel}
            </span>
            <button
              type="button"
              onClick={() => onToggleCanvaProject(project.id)}
              className={`inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-xs font-extrabold transition-colors ${
                isCanvaLabeled
                  ? 'bg-[#7d2ae8] text-white hover:bg-[#6a24c7]'
                  : project.isCanva
                    ? 'bg-[#f1e8fd] text-[#6a24c7] hover:bg-[#7d2ae8] hover:text-white'
                    : 'bg-[#eef2f2] text-[#4c5f5c] hover:bg-[#f1e8fd] hover:text-[#6a24c7]'
              }`}
            >
              <CanvaIcon className="h-4 w-4" />
              {isCanvaLabeled || project.isCanva ? 'Canva Project' : 'Label as Canva'}
            </button>
            {(isCanvaLabeled || project.isCanva) && (
              <button
                type="button"
                onClick={() => onOpenCanvaLinks(project)}
                className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#f1e8fd] px-2.5 py-1 text-xs font-extrabold text-[#6a24c7] transition-colors hover:bg-[#e5d5fb]"
                title="Attach or view Original & Backup Canva links (canva-links.txt)"
              >
                Canva Links
              </button>
            )}
            {project.designers.map((code) => (
              <DesignerBadge
                key={code}
                code={code}
                fullName={designerMappings[code]}
              />
            ))}
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0d211e]">
            {project.name}
          </h1>
        </div>

        <FolderActionsBar
          directory={project.folderPath}
          looseFiles={looseFiles}
          activeTemplate={activeTemplate}
          onNewFolder={onNewFolder}
          onCreateTemplateFolders={onCreateTemplateFolders}
          onOrganizeByFileType={onOrganizeByFileType}
          onOpenInExplorer={onOpenFolderInExplorer}
          onCopyPath={onCopyPath}
        />
      </div>

      {/* Dimension Filter Strip inside Project View */}
      {project.dimensionsList.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onChangeDimension('')}
            className={`rounded-[8px] px-3 py-1.5 text-xs font-bold transition-colors ${
              activeDim === ''
                ? 'bg-[#1a9383] text-white'
                : 'bg-[#e8eded] text-[#4c5f5c] hover:bg-[#dce5e4]'
            }`}
          >
            All Sizes
          </button>
          {project.dimensionsList.map((dim) => (
            <button
              key={dim}
              type="button"
              onClick={() => onChangeDimension(activeDim === dim ? '' : dim)}
              className={`rounded-[8px] px-3 py-1.5 text-xs font-bold tabular-nums transition-colors ${
                activeDim === dim
                  ? 'bg-[#055949] text-white'
                  : 'bg-[#e8eded] text-[#0d211e] hover:bg-[#e2f2ef]'
              }`}
            >
              {dim}
            </button>
          ))}
        </div>
      )}

      {/* Level 3: Date Cards Sorted Newest-First */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#5d6b69]">
            Dates · Newest First
          </h2>
        </div>

        {visibleDates.length === 0 && project.uncategorizedFiles.length === 0 ? (
          <div className="rounded-[16px] bg-white px-6 py-12 text-center">
            <p className="text-sm font-bold text-[#0d211e]">
              Project folder ready for assets
            </p>
            <p className="mt-1 text-xs text-[#5d6b69]">
              Drag &amp; drop files anywhere in this view to auto-name them, or open the folder in
              Explorer to start working.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (onCopyPath) {
                    onCopyPath(project.folderPath);
                  } else if (typeof window.kimp !== 'undefined') {
                    void window.kimp.copyToClipboard(project.folderPath);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#eef2f2] px-4 py-2 text-xs font-bold text-[#055949] transition-colors hover:bg-[#e2eae9]"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy Folder Path
              </button>
              <button
                type="button"
                onClick={() => onOpenFolderInExplorer(project.folderPath)}
                className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#1a9383] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#26a69a]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open Project Folder
              </button>
            </div>
          </div>
        ) : (
        <div className="grid grid-cols-[repeat(auto-fill,240px)] gap-4">
          {visibleDates.map((dateGroup, index) => (
            <DateCard
              key={dateGroup.id}
              dateGroup={dateGroup}
              isFirst={index === 0}
              designerMappings={designerMappings}
              onSelectDate={onSelectDate}
            />
          ))}
        </div>
        )}
      </section>

      {/* Project Subfolders */}
      {project.customSubfolders.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#5d6b69]">
            Project Subfolders
          </h2>
          <div className="grid grid-cols-[repeat(auto-fill,240px)] gap-3">
            {project.customSubfolders.map((folder) => (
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
                className="group flex cursor-pointer items-center justify-between gap-3 rounded-[14px] bg-white px-4 py-3.5 transition-colors hover:bg-[#edf7f5]"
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

      {/* Uncategorized Files */}
      {project.uncategorizedFiles.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#5d6b69]">
            Uncategorized Files
          </h2>
          <div className="grid grid-cols-[repeat(auto-fill,240px)] gap-3">
            <div
              onClick={onOpenUncategorized}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenUncategorized();
                }
              }}
              className="group flex cursor-pointer items-center justify-between gap-3 rounded-[14px] bg-white px-4 py-3.5 transition-colors hover:bg-[#edf7f5]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] bg-[#fff3d6] text-[#946200] transition-colors group-hover:bg-[#1a9383] group-hover:text-white">
                  <Folder className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#0d211e]">
                    Uncategorized Files
                  </p>
                  <p className="text-[11px] font-medium tabular-nums text-[#a4a7aa]">
                    {project.uncategorizedFiles.length}{' '}
                    {project.uncategorizedFiles.length === 1 ? 'file' : 'files'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};

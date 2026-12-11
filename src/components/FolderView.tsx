import React, { useEffect, useMemo, useState } from 'react';
import {
  Folder,
  ExternalLink,
  LayoutGrid,
  List,
} from 'lucide-react';
import {
  FolderTemplate,
  ScannedFile,
  ScannedFolder,
  WorkspaceHierarchy,
} from '../shared/types';
import { getLooseOrganizableFiles } from '../shared/hierarchy';
import { getFileDockCategory } from '../shared/parser';
import { useFileSelection } from '../hooks/useFileSelection';
import { isOutboundNativeDragActive } from '../utils/nativeDrag';
import { FileCard } from './FileCard';
import { DropOverlay, FolderActionsBar } from './FolderActionsBar';
import { QuickDragOutDock } from './QuickDragOutDock';
import { SelectionBar } from './SelectionBar';

interface FolderViewProps {
  folder: ScannedFolder;
  hierarchy: WorkspaceHierarchy;
  designerMappings: Record<string, string>;
  activeTemplate: FolderTemplate;
  layout: 'grid' | 'list';
  contextClientName?: string;
  contextProjectName?: string;
  onChangeLayout: (layout: 'grid' | 'list') => void;
  onSelectSubfolder: (folder: ScannedFolder) => void;
  onOpenFolderInExplorer: (folderPath: string) => void;
  onOpenFile: (file: ScannedFile) => void;
  onFileContextMenu: (e: React.MouseEvent, file: ScannedFile) => void;
  onOpenNamingAssistant?: (file: ScannedFile) => void;
  onDropExternalFiles: (
    filePaths: string[],
    targetDir: string,
    clientName?: string,
    projectName?: string
  ) => void;
  onNewFolder: (targetDir: string) => void;
  onCreateTemplateFolders: (targetDir: string) => void;
  onOrganizeByFileType: (targetDir: string) => void;
  onMoveToTrash?: (files: ScannedFile[]) => void;
}

export const FolderView: React.FC<FolderViewProps> = ({
  folder,
  hierarchy,
  designerMappings,
  activeTemplate,
  layout,
  contextClientName,
  contextProjectName,
  onChangeLayout,
  onSelectSubfolder,
  onOpenFolderInExplorer,
  onOpenFile,
  onFileContextMenu,
  onOpenNamingAssistant,
  onDropExternalFiles,
  onNewFolder,
  onCreateTemplateFolders,
  onOrganizeByFileType,
  onMoveToTrash,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [selectedExt, setSelectedExt] = useState('');

  useEffect(() => {
    setSelectedExt('');
  }, [folder.fullPath]);

  const normalizedKey = folder.fullPath.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
  const subfolders = hierarchy.subfoldersByParentDir.get(normalizedKey) ?? [];
  const directFiles = hierarchy.filesByParentDir.get(normalizedKey) ?? [];
  const directUnmatchedFiles = hierarchy.unmatchedFilesByParentDir?.get(normalizedKey) ?? [];
  const structuredFiles = directFiles.filter((f) => f.parsed !== null);
  const looseOrganizable = getLooseOrganizableFiles(hierarchy, folder.fullPath);

  const allFilesInFolderTree = useMemo(() => {
    const collected: ScannedFile[] = [];
    const queue: string[] = [normalizedKey];
    const visited = new Set<string>();
    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current)) continue;
      visited.add(current);
      const files = hierarchy.filesByParentDir.get(current);
      if (files) collected.push(...files);
      const unmatched = hierarchy.unmatchedFilesByParentDir?.get(current);
      if (unmatched) collected.push(...unmatched);
      const subs = hierarchy.subfoldersByParentDir.get(current);
      if (subs) {
        for (const sub of subs) {
          queue.push(sub.fullPath.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase());
        }
      }
    }
    return collected;
  }, [hierarchy, normalizedKey]);

  const activeExt = useMemo(() => {
    if (!selectedExt) return '';
    return allFilesInFolderTree.some((f) => getFileDockCategory(f) === selectedExt)
      ? selectedExt
      : '';
  }, [allFilesInFolderTree, selectedExt]);

  const displayedStructuredFiles = useMemo(() => {
    if (!activeExt) return structuredFiles;
    return allFilesInFolderTree.filter(
      (f) => f.parsed !== null && getFileDockCategory(f) === activeExt
    );
  }, [structuredFiles, allFilesInFolderTree, activeExt]);

  const displayedUnmatchedFiles = useMemo(() => {
    if (!activeExt) return directUnmatchedFiles;
    return allFilesInFolderTree.filter(
      (f) => f.parsed === null && getFileDockCategory(f) === activeExt
    );
  }, [directUnmatchedFiles, allFilesInFolderTree, activeExt]);

  const orderedVisibleFiles = useMemo(
    () => [...displayedUnmatchedFiles, ...displayedStructuredFiles],
    [displayedUnmatchedFiles, displayedStructuredFiles]
  );

  const selection = useFileSelection(orderedVisibleFiles, folder.fullPath);

  const handleDragOver = (e: React.DragEvent) => {
    if (isOutboundNativeDragActive()) return;
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (!isDragging) setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget === e.target) setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    if (isOutboundNativeDragActive()) {
      setIsDragging(false);
      return;
    }
    e.preventDefault();
    setIsDragging(false);
    const paths = Array.from(e.dataTransfer.files)
      .map((f) => (typeof window.kimp !== 'undefined' ? window.kimp.getPathForFile(f) : ''))
      .filter(Boolean);
    if (paths.length > 0) {
      onDropExternalFiles(paths, folder.fullPath, contextClientName, contextProjectName);
    }
  };

  return (
    <div
      className="relative min-h-full space-y-7"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <DropOverlay
        visible={isDragging}
        title={`Drop files into ${folder.name}`}
        subtitle="Launch the Smart Naming Assistant to rename and move files cleanly."
      />

      {/* Header */}
      <div className="space-y-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0d211e]">
            {folder.name}
          </h1>
          <p className="mt-1 text-sm text-[#5d6b69]">
            <span className="font-bold tabular-nums text-[#055949]">{subfolders.length}</span>{' '}
            {subfolders.length === 1 ? 'subfolder' : 'subfolders'} ·{' '}
            <span className="font-bold tabular-nums text-[#055949]">{directFiles.length}</span>{' '}
            direct {directFiles.length === 1 ? 'file' : 'files'}
            {activeExt ? ` · Filtered: .${activeExt}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <QuickDragOutDock
            files={allFilesInFolderTree}
            activeExtension={activeExt}
            onToggleExtension={setSelectedExt}
          />

          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            <FolderActionsBar
              directory={folder.fullPath}
              looseFiles={looseOrganizable}
              activeTemplate={activeTemplate}
              onNewFolder={onNewFolder}
              onCreateTemplateFolders={onCreateTemplateFolders}
              onOrganizeByFileType={onOrganizeByFileType}
              onOpenInExplorer={onOpenFolderInExplorer}
            />

            <div className="inline-flex rounded-[8px] bg-[#e8eded] p-1">
              <button
                type="button"
                aria-label="Grid view"
                onClick={() => onChangeLayout('grid')}
                className={`inline-flex items-center gap-1 rounded-[6px] px-2.5 py-1 text-xs font-bold transition-colors ${
                  layout === 'grid'
                    ? 'bg-[#1a9383] text-white'
                    : 'text-[#4c5f5c] hover:text-[#055949]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="List view"
                onClick={() => onChangeLayout('list')}
                className={`inline-flex items-center gap-1 rounded-[6px] px-2.5 py-1 text-xs font-bold transition-colors ${
                  layout === 'list'
                    ? 'bg-[#1a9383] text-white'
                    : 'text-[#4c5f5c] hover:text-[#055949]'
                }`}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Subfolders */}
      {subfolders.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#5d6b69]">
            Folders ({subfolders.length})
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {subfolders.map((sub) => (
              <div
                key={sub.fullPath}
                onClick={() => onSelectSubfolder(sub)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectSubfolder(sub);
                  }
                }}
                className="group flex cursor-pointer items-center justify-between gap-3 rounded-[12px] bg-white px-4 py-3.5 transition-colors hover:bg-[#edf7f5]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] bg-[#e2f2ef] text-[#055949] transition-colors group-hover:bg-[#1a9383] group-hover:text-white">
                    <Folder className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#0d211e]" title={sub.name}>
                      {sub.name}
                    </p>
                    <p className="text-[11px] font-medium tabular-nums text-[#a4a7aa]">
                      {sub.totalFileCount} {sub.totalFileCount === 1 ? 'file' : 'files'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Open ${sub.name} in Explorer`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenFolderInExplorer(sub.fullPath);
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

      {/* Explorer-style multi-file selection bar */}
      <SelectionBar
        selectedFiles={selection.selectedFiles}
        totalCount={orderedVisibleFiles.length}
        onSelectAll={selection.selectAll}
        onClear={selection.clearSelection}
        onMoveToTrash={onMoveToTrash}
      />

      {/* Uncategorized Files in Folder */}
      {displayedUnmatchedFiles.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#946200]">
            Uncategorized Files ({displayedUnmatchedFiles.length})
          </h2>
          {layout === 'grid' ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {displayedUnmatchedFiles.map((file) => (
                <FileCard
                  key={file.id}
                  file={file}
                  layout="grid"
                  designerMappings={designerMappings}
                  onOpen={onOpenFile}
                  onContextMenu={onFileContextMenu}
                  onOpenNamingAssistant={onOpenNamingAssistant}
                  isSelected={selection.isSelected(file.id)}
                  onSelectClick={selection.handleCardClick}
                  getDragFiles={selection.getDragFiles}
                />
              ))}
            </div>
          ) : (
            <div className="space-y-2">
              {displayedUnmatchedFiles.map((file) => (
                <FileCard
                  key={file.id}
                  file={file}
                  layout="list"
                  designerMappings={designerMappings}
                  onOpen={onOpenFile}
                  onContextMenu={onFileContextMenu}
                  onOpenNamingAssistant={onOpenNamingAssistant}
                  isSelected={selection.isSelected(file.id)}
                  onSelectClick={selection.handleCardClick}
                  getDragFiles={selection.getDragFiles}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Structured Files */}
      {displayedStructuredFiles.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#5d6b69]">
            Structured Assets ({displayedStructuredFiles.length})
          </h2>
          {layout === 'grid' ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {displayedStructuredFiles.map((file) => (
                <FileCard
                  key={file.id}
                  file={file}
                  layout="grid"
                  designerMappings={designerMappings}
                  onOpen={onOpenFile}
                  onContextMenu={onFileContextMenu}
                  isSelected={selection.isSelected(file.id)}
                  onSelectClick={selection.handleCardClick}
                  getDragFiles={selection.getDragFiles}
                />
              ))}
            </div>
          ) : (
            <div className="space-y-2">
              {displayedStructuredFiles.map((file) => (
                <FileCard
                  key={file.id}
                  file={file}
                  layout="list"
                  designerMappings={designerMappings}
                  onOpen={onOpenFile}
                  onContextMenu={onFileContextMenu}
                  isSelected={selection.isSelected(file.id)}
                  onSelectClick={selection.handleCardClick}
                  getDragFiles={selection.getDragFiles}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {subfolders.length === 0 &&
        displayedStructuredFiles.length === 0 &&
        displayedUnmatchedFiles.length === 0 && (
        <div className="rounded-[12px] bg-white px-8 py-14 text-center">
          <p className="text-sm font-bold text-[#0d211e]">
            No matching project files in this folder yet
          </p>
          <p className="mt-1 text-xs text-[#5d6b69]">
            Create subfolders, apply a project folder template, or drag &amp; drop files here to
            rename and add them.
          </p>
        </div>
      )}
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { ArrowLeft, FolderOpen, LayoutGrid, List } from 'lucide-react';
import { ScannedFile } from '../shared/types';
import { getFileDockCategory } from '../shared/parser';
import { useFileSelection } from '../hooks/useFileSelection';
import { FileCard } from './FileCard';
import { QuickDragOutDock } from './QuickDragOutDock';
import { SelectionBar } from './SelectionBar';

interface UncategorizedViewProps {
  title: string;
  files: ScannedFile[];
  designerMappings: Record<string, string>;
  layout: 'grid' | 'list';
  onChangeLayout: (layout: 'grid' | 'list') => void;
  onOpenFile: (file: ScannedFile) => void;
  onContextMenu: (e: React.MouseEvent, file: ScannedFile) => void;
  onOpenNamingAssistant: (file: ScannedFile) => void;
  onBack: () => void;
  onMoveToTrash?: (files: ScannedFile[]) => void;
}

export const UncategorizedView: React.FC<UncategorizedViewProps> = ({
  title,
  files,
  designerMappings,
  layout,
  onChangeLayout,
  onOpenFile,
  onContextMenu,
  onOpenNamingAssistant,
  onBack,
  onMoveToTrash,
}) => {
  const [selectedExt, setSelectedExt] = useState('');

  const activeExt = useMemo(() => {
    if (!selectedExt) return '';
    return files.some((f) => getFileDockCategory(f) === selectedExt) ? selectedExt : '';
  }, [files, selectedExt]);

  const displayedFiles = useMemo(() => {
    if (!activeExt) return files;
    return files.filter((f) => getFileDockCategory(f) === activeExt);
  }, [files, activeExt]);

  const selection = useFileSelection(displayedFiles, title);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-3">
        <div className="min-w-0">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#fff3d6] px-2.5 py-1 text-xs font-extrabold text-[#946200]">
              <FolderOpen className="h-3.5 w-3.5" />
              Naming Review
            </span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0d211e]">
            {title} · Uncategorized Files
          </h1>
          <p className="mt-0.5 text-sm text-[#5d6b69]">
            <span className="font-bold tabular-nums text-[#055949]">
              {displayedFiles.length}
            </span>{' '}
            {displayedFiles.length === 1 ? 'file' : 'files'}
            {activeExt ? ` (${activeExt})` : ''} not matching the required naming format ·
            Double-click to open or click <span className="font-semibold text-[#055949]">Name File</span>{' '}
            to rename
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <QuickDragOutDock
            files={files}
            activeExtension={activeExt}
            onToggleExtension={setSelectedExt}
          />

          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] bg-[#e8eded] px-3.5 py-2 text-xs font-bold text-[#4c5f5c] transition-colors hover:bg-[#dce5e4] hover:text-[#055949]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>

            <div className="inline-flex rounded-[10px] bg-[#e8eded] p-1.5">
              <button
                type="button"
                aria-label="Grid view"
                onClick={() => onChangeLayout('grid')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[8px] px-3 py-2 text-xs font-bold transition-colors ${
                  layout === 'grid'
                    ? 'bg-[#1a9383] text-white'
                    : 'text-[#4c5f5c] hover:text-[#055949]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Grid
              </button>
              <button
                type="button"
                aria-label="List view"
                onClick={() => onChangeLayout('list')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[8px] px-3 py-2 text-xs font-bold transition-colors ${
                  layout === 'list'
                    ? 'bg-[#1a9383] text-white'
                    : 'text-[#4c5f5c] hover:text-[#055949]'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                List
              </button>
            </div>
          </div>
        </div>
      </div>

      <SelectionBar
        selectedFiles={selection.selectedFiles}
        totalCount={displayedFiles.length}
        onSelectAll={selection.selectAll}
        onClear={selection.clearSelection}
        onMoveToTrash={onMoveToTrash}
      />

      {displayedFiles.length === 0 ? (
        <div className="rounded-[12px] bg-white px-8 py-14 text-center">
          <p className="text-sm font-bold text-[#0d211e]">
            No uncategorized files remaining
          </p>
          <p className="mt-1 text-xs text-[#5d6b69]">
            All files in this location now follow the standard naming format.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="mt-5 inline-flex items-center gap-2 rounded-[8px] bg-[#1a9383] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#26a69a]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Return
          </button>
        </div>
      ) : layout === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {displayedFiles.map((file) => (
            <FileCard
              key={file.id}
              file={file}
              layout="grid"
              designerMappings={designerMappings}
              onOpen={onOpenFile}
              onContextMenu={onContextMenu}
              onOpenNamingAssistant={onOpenNamingAssistant}
              isSelected={selection.isSelected(file.id)}
              onSelectClick={selection.handleCardClick}
              getDragFiles={selection.getDragFiles}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {displayedFiles.map((file) => (
            <FileCard
              key={file.id}
              file={file}
              layout="list"
              designerMappings={designerMappings}
              onOpen={onOpenFile}
              onContextMenu={onContextMenu}
              onOpenNamingAssistant={onOpenNamingAssistant}
              isSelected={selection.isSelected(file.id)}
              onSelectClick={selection.handleCardClick}
              getDragFiles={selection.getDragFiles}
            />
          ))}
        </div>
      )}
    </div>
  );
};

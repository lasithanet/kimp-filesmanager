import React, { useEffect, useMemo, useState } from 'react';
import { LayoutGrid, List, Layers, AlignJustify, Maximize2 } from './HugeIcons';
import {
  DateGroupSummary,
  ProjectSummary,
  ScannedFile,
} from '../shared/types';
import { getFileDockCategory } from '../shared/parser';
import { FileContextSelection, useFileSelection } from '../hooks/useFileSelection';
import { FileCard } from './FileCard';
import { QuickDragOutDock } from './QuickDragOutDock';
import { DesignerBadge } from './Tooltip';

interface FileBrowserProps {
  project: ProjectSummary;
  dateGroup: DateGroupSummary;
  designerMappings: Record<string, string>;
  viewMode: 'grouped' | 'flat';
  layout: 'grid' | 'list';
  selectedDimension: string;
  onChangeDimension: (dim: string) => void;
  onChangeViewMode: (mode: 'grouped' | 'flat') => void;
  onChangeLayout: (layout: 'grid' | 'list') => void;
  onOpenFile: (file: ScannedFile) => void;
  onContextMenu: (
    e: React.MouseEvent,
    file: ScannedFile,
    selection?: FileContextSelection
  ) => void;
  onMoveToTrash?: (files: ScannedFile[]) => void;
}

export const FileBrowser: React.FC<FileBrowserProps> = ({
  dateGroup,
  designerMappings,
  viewMode,
  layout,
  selectedDimension,
  onChangeDimension,
  onChangeViewMode,
  onChangeLayout,
  onOpenFile,
  onContextMenu,
  onMoveToTrash,
}) => {
  const [selectedExt, setSelectedExt] = useState('');

  useEffect(() => {
    setSelectedExt('');
  }, [dateGroup.id]);

  const activeDim =
    selectedDimension && dateGroup.dimensionsList.includes(selectedDimension)
      ? selectedDimension
      : '';

  const dimFilteredFiles = useMemo(() => {
    if (!activeDim) return dateGroup.files;
    return dateGroup.files.filter((f) => f.parsed?.dimensions === activeDim);
  }, [dateGroup.files, activeDim]);

  const activeExt = useMemo(() => {
    if (!selectedExt) return '';
    const hasMatch = dimFilteredFiles.some(
      (f) => getFileDockCategory(f) === selectedExt
    );
    return hasMatch ? selectedExt : '';
  }, [dimFilteredFiles, selectedExt]);

  const filteredVersions = useMemo(() => {
    if (!activeDim && !activeExt) return dateGroup.versions;
    return dateGroup.versions
      .map((vg) => {
        const revisions = vg.revisions
          .map((rg) => ({
            ...rg,
            files: rg.files.filter((f) => {
              if (activeDim && f.parsed?.dimensions !== activeDim) return false;
              if (activeExt && getFileDockCategory(f) !== activeExt) {
                return false;
              }
              return true;
            }),
          }))
          .filter((rg) => rg.files.length > 0);
        return {
          ...vg,
          revisions,
          files: revisions.flatMap((r) => r.files),
        };
      })
      .filter((vg) => vg.files.length > 0);
  }, [dateGroup.versions, activeDim, activeExt]);

  const filteredFlatFiles = useMemo(() => {
    if (!activeExt) return dimFilteredFiles;
    return dimFilteredFiles.filter((f) => getFileDockCategory(f) === activeExt);
  }, [dimFilteredFiles, activeExt]);

  const orderedVisibleFiles = useMemo(() => {
    if (viewMode === 'flat') return filteredFlatFiles;
    return filteredVersions.flatMap((vg) => vg.revisions.flatMap((rg) => rg.files));
  }, [viewMode, filteredFlatFiles, filteredVersions]);

  const selection = useFileSelection(orderedVisibleFiles, dateGroup.id, onMoveToTrash);
  const handleFileContextMenu = (e: React.MouseEvent, file: ScannedFile) =>
    onContextMenu(e, file, selection.getContextSelection());

  return (
    <div className="space-y-6" onClick={selection.handleBackgroundClick}>
      {/* Header + Quick Drag-Out Dock & View Mode / Layout Toggles */}
      <div className="space-y-3">
        <div className="min-w-0">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <span className="rounded-[8px] bg-[#055949] px-2.5 py-1 text-xs font-extrabold tabular-nums text-white">
              Highest: {dateGroup.highestLabel}
            </span>
            {dateGroup.designers.map((code) => (
              <DesignerBadge
                key={code}
                code={code}
                fullName={designerMappings[code]}
              />
            ))}
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight tabular-nums text-[#0d211e]">
            {dateGroup.dateStr}
          </h1>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <QuickDragOutDock
            files={dimFilteredFiles}
            activeExtension={activeExt}
            onToggleExtension={setSelectedExt}
          />
        </div>
      </div>

      {/* Dimension Filter Strip & View Mode / Layout Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {dateGroup.dimensionsList.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5d6b69]">
              <Maximize2 className="h-3.5 w-3.5 text-[#1a9383]" />
              Dimensions:
            </span>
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
            {dateGroup.dimensionsList.map((dim) => (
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

        {/* Right-Side Segmented Controls */}
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          {/* Grouped vs Flat */}
          <div className="inline-flex rounded-[10px] bg-[#e8eded] p-1.5">
            <button
              type="button"
              onClick={() => onChangeViewMode('grouped')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[8px] px-3 py-2 text-xs font-bold transition-colors ${
                viewMode === 'grouped'
                  ? 'bg-[#1a9383] text-white'
                  : 'text-[#4c5f5c] hover:text-[#055949]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Version / Rev
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('flat')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[8px] px-3 py-2 text-xs font-bold transition-colors ${
                viewMode === 'flat'
                  ? 'bg-[#1a9383] text-white'
                  : 'text-[#4c5f5c] hover:text-[#055949]'
              }`}
            >
              <AlignJustify className="h-3.5 w-3.5" />
              Flat
            </button>
          </div>

          {/* Grid vs List */}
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

      {/* Grouped by Version -> Revision (plus Standard / Unversioned and Base tags) */}
      {viewMode === 'grouped' ? (
        (() => {
          const isSingleFilePerVersion =
            layout === 'grid' &&
            filteredVersions.length > 1 &&
            filteredVersions.every((vg) => vg.files.length < 2);

          return (
            <div
              className={
                isSingleFilePerVersion
                  ? 'grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
                  : 'space-y-7'
              }
            >
              {filteredVersions.map((versionGroup) => {
                const isUnversioned = versionGroup.version === null;
                return (
                  <section
                    key={versionGroup.version ?? 'standard-unversioned'}
                    className="rounded-[12px] bg-[#eaf0ef] p-5 space-y-5"
                  >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`rounded-[8px] px-3 py-1 text-xs font-extrabold tracking-wide text-white ${
                        isUnversioned ? 'bg-[#5d6b69]' : 'bg-[#055949]'
                      }`}
                    >
                      {versionGroup.label}
                    </span>
                    <span className="text-xs font-semibold tabular-nums text-[#5d6b69]">
                      {!isUnversioned && (
                        <>
                          {versionGroup.revisions.length}{' '}
                          {versionGroup.revisions.length === 1 ? 'revision' : 'revisions'} ·{' '}
                        </>
                      )}
                      {versionGroup.files.length}{' '}
                      {versionGroup.files.length === 1 ? 'file' : 'files'}
                    </span>
                  </div>
                </div>

                <div className="space-y-5">
                  {versionGroup.revisions.map((revGroup) => (
                      <div
                        key={`${versionGroup.version ?? 'u'}-${revGroup.revision ?? 'base'}`}
                        className="space-y-3"
                      >
                        {layout === 'grid' ? (
                          <div
                            className={
                              isSingleFilePerVersion
                                ? 'grid grid-cols-1 gap-4'
                                : 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
                            }
                          >
                            {revGroup.files.map((file) => (
                              <FileCard
                                key={file.id}
                                file={file}
                                layout="grid"
                                designerMappings={designerMappings}
                                onOpen={onOpenFile}
                                onContextMenu={handleFileContextMenu}
                                isSelected={selection.isSelected(file.id)}
                                onSelectClick={selection.handleCardClick}
                                getDragFiles={selection.getDragFiles}
                              />
                            ))}
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {revGroup.files.map((file) => (
                              <FileCard
                                key={file.id}
                                file={file}
                                layout="list"
                                designerMappings={designerMappings}
                                onOpen={onOpenFile}
                                onContextMenu={handleFileContextMenu}
                                isSelected={selection.isSelected(file.id)}
                                onSelectClick={selection.handleCardClick}
                                getDragFiles={selection.getDragFiles}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                  ))}
                </div>
              </section>
              );
            })}
          </div>
          );
        })()
      ) : layout === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredFlatFiles.map((file) => (
            <FileCard
              key={file.id}
              file={file}
              layout="grid"
              designerMappings={designerMappings}
              onOpen={onOpenFile}
              onContextMenu={handleFileContextMenu}
              isSelected={selection.isSelected(file.id)}
              onSelectClick={selection.handleCardClick}
              getDragFiles={selection.getDragFiles}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {filteredFlatFiles.map((file) => (
            <FileCard
              key={file.id}
              file={file}
              layout="list"
              designerMappings={designerMappings}
              onOpen={onOpenFile}
              onContextMenu={handleFileContextMenu}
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

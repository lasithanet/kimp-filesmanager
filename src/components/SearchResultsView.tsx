import React from 'react';
import { FolderOpen, LayoutGrid, List, SearchX } from 'lucide-react';
import { ClientSummary, ProjectSummary, ScannedFile } from '../shared/types';
import { useFileSelection } from '../hooks/useFileSelection';
import { FileCard } from './FileCard';
import { SelectionBar } from './SelectionBar';
import { DesignerBadge } from './Tooltip';
import { FormatChip } from './FormatTile';

interface SearchResultsViewProps {
  clients: ClientSummary[];
  projects: ProjectSummary[];
  files: ScannedFile[];
  designerMappings: Record<string, string>;
  layout: 'grid' | 'list';
  onChangeLayout: (layout: 'grid' | 'list') => void;
  onSelectClient: (client: ClientSummary) => void;
  onSelectProject: (clientName: string, project: ProjectSummary) => void;
  onOpenFile: (file: ScannedFile) => void;
  onFileContextMenu: (e: React.MouseEvent, file: ScannedFile) => void;
  onOpenNamingAssistant: (file: ScannedFile) => void;
  onMoveToTrash?: (files: ScannedFile[]) => void;
}

export const SearchResultsView: React.FC<SearchResultsViewProps> = ({
  clients,
  projects,
  files,
  designerMappings,
  layout,
  onChangeLayout,
  onSelectClient,
  onSelectProject,
  onOpenFile,
  onFileContextMenu,
  onOpenNamingAssistant,
  onMoveToTrash,
}) => {
  const selection = useFileSelection(files);
  const isEmpty = clients.length === 0 && projects.length === 0 && files.length === 0;

  if (isEmpty) {
    return (
      <div className="flex flex-col items-center justify-center rounded-[12px] bg-white px-8 py-16 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-[12px] bg-[#e8eded] text-[#a4a7aa]">
          <SearchX className="h-7 w-7" />
        </div>
        <h2 className="text-lg font-extrabold text-[#0d211e]">No matching assets</h2>
        <p className="mt-1 text-sm text-[#5d6b69]">
          Try adjusting your search query or clearing one of the active filters.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#0d211e]">Filtered Results</h1>
          <p className="mt-0.5 text-sm text-[#5d6b69]">
            <span className="font-bold tabular-nums text-[#055949]">{clients.length}</span>{' '}
            clients ·{' '}
            <span className="font-bold tabular-nums text-[#055949]">{projects.length}</span>{' '}
            projects ·{' '}
            <span className="font-bold tabular-nums text-[#055949]">{files.length}</span> files
          </p>
        </div>

        <div className="inline-flex rounded-[8px] bg-[#e8eded] p-1">
          <button
            type="button"
            onClick={() => onChangeLayout('grid')}
            className={`inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-bold transition-colors ${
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
            onClick={() => onChangeLayout('list')}
            className={`inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-bold transition-colors ${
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

      {/* Matching Clients */}
      {clients.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#5d6b69]">
            Matching Clients ({clients.length})
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {clients.map((client) => (
              <button
                key={client.id}
                type="button"
                onClick={() => onSelectClient(client)}
                className="group flex items-center justify-between gap-3 rounded-[12px] bg-white px-4 py-3.5 text-left transition-colors hover:bg-[#edf7f5]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-[#e2f2ef] text-[#055949] group-hover:bg-[#1a9383] group-hover:text-white">
                    <FolderOpen className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold text-[#0d211e]">
                      {client.name}
                    </span>
                    <span className="block text-[11px] tabular-nums text-[#a4a7aa]">
                      {client.projectCount} projects · {client.totalFileCount} files
                    </span>
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Matching Projects */}
      {projects.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#5d6b69]">
            Matching Projects ({projects.length})
          </h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {projects.map((project) => (
              <button
                key={project.id}
                type="button"
                onClick={() => onSelectProject(project.clientName, project)}
                className="group flex flex-col gap-2.5 rounded-[12px] bg-white p-4 text-left transition-colors hover:bg-[#edf7f5]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#1a9383]">
                    {project.clientName}
                  </span>
                  <span className="rounded-[6px] bg-[#e2f2ef] px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-[#055949]">
                    {project.latestVersionLabel}
                  </span>
                </div>
                <span className="truncate text-sm font-extrabold text-[#0d211e]">
                  {project.name}
                </span>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {project.designers.map((code) => (
                      <DesignerBadge
                        key={code}
                        code={code}
                        fullName={designerMappings[code]}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-1">
                    {project.extensions.slice(0, 4).map((ext) => (
                      <FormatChip key={ext} extensionUpper={ext} />
                    ))}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Matching Files */}
      {files.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#5d6b69]">
            Matching Files ({files.length})
          </h2>
          <SelectionBar
            selectedFiles={selection.selectedFiles}
            totalCount={files.length}
            onSelectAll={selection.selectAll}
            onClear={selection.clearSelection}
            onMoveToTrash={onMoveToTrash}
          />
          {layout === 'grid' ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {files.map((file) => (
                <FileCard
                  key={file.id}
                  file={file}
                  layout="grid"
                  designerMappings={designerMappings}
                  onOpen={onOpenFile}
                  onContextMenu={onFileContextMenu}
                  onOpenNamingAssistant={onOpenNamingAssistant}
                  showHierarchySubtitle
                  isSelected={selection.isSelected(file.id)}
                  onSelectClick={selection.handleCardClick}
                  getDragFiles={selection.getDragFiles}
                />
              ))}
            </div>
          ) : (
            <div className="space-y-2">
              {files.map((file) => (
                <FileCard
                  key={file.id}
                  file={file}
                  layout="list"
                  designerMappings={designerMappings}
                  onOpen={onOpenFile}
                  onContextMenu={onFileContextMenu}
                  onOpenNamingAssistant={onOpenNamingAssistant}
                  showHierarchySubtitle
                  isSelected={selection.isSelected(file.id)}
                  onSelectClick={selection.handleCardClick}
                  getDragFiles={selection.getDragFiles}
                />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};

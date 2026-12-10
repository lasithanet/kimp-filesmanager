import React, { useEffect, useMemo, useState } from 'react';
import {
  ExternalLink,
  FolderOpen,
  FolderSearch,
  Layers,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  ClientSummary,
  ScannedFile,
  WorkspaceHierarchy,
} from '../shared/types';
import { formatRelativeDate } from '../shared/parser';
import { getLooseOrganizableFiles } from '../shared/hierarchy';
import { DesignerBadge, Tooltip } from './Tooltip';
import { FormatChip } from './FormatTile';
import { UncategorizedFolderCard } from './UncategorizedFolderCard';

const PAGE_SIZE_OPTIONS = [12, 24, 48] as const;

interface ClientGridProps {
  hierarchy: WorkspaceHierarchy;
  designerMappings: Record<string, string>;
  onSelectClient: (client: ClientSummary) => void;
  onOpenUncategorized: () => void;
  onSelectRootFolder: () => void;
  onOpenFolderInExplorer: (folderPath: string) => void;
  onOrganizeByFileType: (targetDir: string) => void;
  onOpenFile?: (file: ScannedFile) => void;
}

function getPageNumbers(currentPage: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < totalPages - 1) pages.push('ellipsis');
  pages.push(totalPages);

  return pages;
}

export const ClientGrid: React.FC<ClientGridProps> = ({
  hierarchy,
  designerMappings,
  onSelectClient,
  onOpenUncategorized,
  onSelectRootFolder,
  onOpenFolderInExplorer,
  onOrganizeByFileType,
}) => {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(12);

  const totalClients = hierarchy.clients.length;
  const totalPages = Math.max(1, Math.ceil(totalClients / pageSize));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (page !== safePage) {
      setPage(safePage);
    }
  }, [page, safePage]);

  // Reset to page 1 when workspace root changes
  useEffect(() => {
    setPage(1);
  }, [hierarchy.rootDir]);

  const paginatedClients = useMemo(() => {
    const startIdx = (safePage - 1) * pageSize;
    return hierarchy.clients.slice(startIdx, startIdx + pageSize);
  }, [hierarchy.clients, safePage, pageSize]);

  const startItem = totalClients === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endItem = Math.min(totalClients, safePage * pageSize);
  const pageNumbers = useMemo(
    () => getPageNumbers(safePage, totalPages),
    [safePage, totalPages]
  );

  const rootLooseFiles = getLooseOrganizableFiles(hierarchy, hierarchy.rootDir);

  // Zero-Match Empty State
  if (totalClients === 0 && hierarchy.rootUncategorizedFiles.length === 0) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <div className="w-full max-w-[560px] rounded-[12px] bg-white px-8 py-12 text-center">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-[12px] bg-[#e2f2ef] text-[#1a9383]">
            <FolderSearch className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-extrabold tracking-tight text-[#0d211e]">
            No matching project files found in this directory
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#5d6b69]">
            Folders without matching project assets are automatically hidden. Rename or select a
            workspace containing files formatted as:
          </p>

          <div className="mt-5 rounded-[10px] bg-[#f4f6f6] px-4 py-3.5 text-left">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#a4a7aa]">
              Expected Filename Format
            </p>
            <p className="mt-1 break-all font-mono text-xs font-bold text-[#055949]">
              {'{ClientName}[-_]{ProjectName}(?:[-_]{Dimensions})?[-_]{DesignerShortName}[-_]{Date}(?:[-_]V{Version})?(?:[-_]R{Revision})?.{ext}'}
            </p>
            <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-[#a4a7aa]">
              Example
            </p>
            <p className="mt-0.5 break-all font-mono text-xs font-semibold text-[#4c5f5c]">
              PrintsAndVinyl-Talkin&apos; Tacos Paper Towel and Soap Dispensers-1080x1350px-LM-03-Dec-2026-V1-R1.psd
            </p>
          </div>

          <div className="mt-7 flex justify-center">
            <button
              type="button"
              onClick={onSelectRootFolder}
              className="inline-flex items-center gap-2 rounded-[8px] bg-[#1a9383] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#26a69a]"
            >
              <FolderOpen className="h-4 w-4" />
              Select Another Folder
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      {/* Header & Workspace Metrics */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0d211e]">
            All Clients
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {rootLooseFiles.length > 0 && (
            <button
              type="button"
              onClick={() => onOrganizeByFileType(hierarchy.rootDir)}
              className="inline-flex h-9 items-center gap-2 rounded-[8px] bg-[#055949] px-3.5 text-xs font-bold text-white transition-colors hover:bg-[#1a9383]"
            >
              <Layers className="h-3.5 w-3.5 text-[#26a69a]" />
              <span>Organize by File Type</span>
              <span className="rounded-full bg-[#26a69a] px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-white">
                {rootLooseFiles.length}
              </span>
            </button>
          )}
          <Tooltip label="Open root directory in OS Explorer">
            <button
              type="button"
              aria-label="Open root directory in OS Explorer"
              onClick={() => onOpenFolderInExplorer(hierarchy.rootDir)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#e8eded] text-[#4c5f5c] transition-colors hover:bg-[#dce5e4] hover:text-[#055949]"
            >
              <ExternalLink className="h-4 w-4" />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Level 1: Paginated Client Cards Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {safePage === 1 && hierarchy.rootUncategorizedFiles.length > 0 && (
          <UncategorizedFolderCard
            files={hierarchy.rootUncategorizedFiles}
            subtitle="Workspace files not matching standard naming"
            onOpen={onOpenUncategorized}
          />
        )}
        {paginatedClients.map((client) => (
          <div
            key={client.id}
            onClick={() => onSelectClient(client)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectClient(client);
              }
            }}
            className="card-cv-grid group flex cursor-pointer flex-col justify-between rounded-[12px] bg-white p-5 transition-colors duration-150 hover:bg-[#edf7f5]"
          >
            <div>
              <div className="mb-4 flex items-start justify-between gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-[10px] bg-[#e2f2ef] text-[#055949] transition-colors group-hover:bg-[#1a9383] group-hover:text-white">
                  <FolderOpen className="h-5 w-5" />
                </div>

                <Tooltip label="Open client folder in Explorer">
                  <button
                    type="button"
                    aria-label={`Open ${client.name} in Explorer`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenFolderInExplorer(client.folderPath);
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#eef2f2] text-[#5d6b69] transition-colors hover:bg-[#1a9383] hover:text-white"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </button>
                </Tooltip>
              </div>

              <h2
                className="truncate text-base font-extrabold text-[#0d211e] group-hover:text-[#055949]"
                title={client.name}
              >
                {client.name}
              </h2>

              {/* Metrics Well */}
              <div className="mt-4">
                <div className="rounded-[8px] bg-[#f4f6f6] px-3 py-2 transition-colors group-hover:bg-white">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#a4a7aa]">
                    Projects
                  </span>
                  <span className="mt-0.5 block text-lg font-extrabold tabular-nums text-[#055949]">
                    {client.projectCount}
                  </span>
                </div>
              </div>
            </div>

            {/* Footer: Designers, Extensions & Last Modified */}
            <div className="mt-4 space-y-2.5 pt-1">
              {(client.designers.length > 0 || client.extensions.length > 0) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {client.designers.slice(0, 3).map((code) => (
                    <DesignerBadge
                      key={code}
                      code={code}
                      fullName={designerMappings[code]}
                    />
                  ))}
                  {client.extensions.slice(0, 3).map((ext) => (
                    <FormatChip key={ext} extensionUpper={ext} />
                  ))}
                  {client.extensions.length > 3 && (
                    <span className="rounded-[6px] bg-[#e8eded] px-1.5 py-0.5 text-[10px] font-bold text-[#5d6b69]">
                      +{client.extensions.length - 3}
                    </span>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between text-[11px] font-medium text-[#a4a7aa]">
                <span>Updated {formatRelativeDate(client.lastModifiedMs)}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Flat Solid Pagination Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[12px] bg-white px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold tabular-nums text-[#5d6b69]">
            Showing{' '}
            <strong className="font-extrabold text-[#055949]">
              {startItem}–{endItem}
            </strong>{' '}
            of{' '}
            <strong className="font-extrabold text-[#0d211e]">{totalClients}</strong>{' '}
            {totalClients === 1 ? 'client' : 'clients'}
          </span>

          <div className="inline-flex items-center gap-1 rounded-[8px] bg-[#e8eded] p-1">
            <span className="px-2 text-[11px] font-bold text-[#5d6b69]">Per page</span>
            {PAGE_SIZE_OPTIONS.map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => {
                  setPageSize(size);
                  setPage(1);
                }}
                className={`rounded-[6px] px-2.5 py-1 text-xs font-bold tabular-nums transition-colors ${
                  pageSize === size
                    ? 'bg-[#1a9383] text-white'
                    : 'text-[#4c5f5c] hover:text-[#055949]'
                }`}
              >
                {size}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Previous page"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex h-8 items-center gap-1 rounded-[8px] bg-[#e8eded] px-2.5 text-xs font-bold text-[#0d211e] transition-colors hover:bg-[#dce5e4] disabled:bg-[#f4f6f6] disabled:text-[#a4a7aa]"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev
          </button>

          {pageNumbers.map((item, idx) =>
            item === 'ellipsis' ? (
              <span
                key={`ellipsis-${idx}`}
                className="px-1.5 text-xs font-bold text-[#a4a7aa]"
              >
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                aria-label={`Page ${item}`}
                aria-current={item === safePage ? 'page' : undefined}
                onClick={() => setPage(item)}
                className={`h-8 min-w-[32px] rounded-[8px] px-2.5 text-xs font-extrabold tabular-nums transition-colors ${
                  item === safePage
                    ? 'bg-[#1a9383] text-white'
                    : 'bg-[#e8eded] text-[#0d211e] hover:bg-[#e2f2ef] hover:text-[#055949]'
                }`}
              >
                {item}
              </button>
            )
          )}

          <button
            type="button"
            aria-label="Next page"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex h-8 items-center gap-1 rounded-[8px] bg-[#e8eded] px-2.5 text-xs font-bold text-[#0d211e] transition-colors hover:bg-[#dce5e4] disabled:bg-[#f4f6f6] disabled:text-[#a4a7aa]"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Search,
  X,
  RefreshCw,
  FileArchive,
  FileCode2,
  Upload,
  User,
} from './HugeIcons';
import { FilterState, ScanProgressPayload, WorkspaceHierarchy } from '../shared/types';
import { hasActiveFilters } from '../shared/hierarchy';
import { CustomSelect } from './CustomSelect';
import { CalendarPopover } from './CalendarPopover';

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

interface TopBarProps {
  breadcrumbs: BreadcrumbItem[];
  hierarchy: WorkspaceHierarchy | null;
  filters: FilterState;
  designerMappings: Record<string, string>;
  isScanning: boolean;
  onChangeFilters: (next: FilterState) => void;
  onRefresh: () => void;
  onImportZip: () => void;
  onUploadFiles: () => void;
  onBackToSearch?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  breadcrumbs,
  hierarchy,
  filters,
  designerMappings,
  isScanning,
  onChangeFilters,
  onRefresh,
  onImportZip,
  onUploadFiles,
  onBackToSearch,
}) => {
  const filtersActive = hasActiveFilters(filters);
  const [scanProgress, setScanProgress] = useState<ScanProgressPayload | null>(null);
  const [searchInput, setSearchInput] = useState(filters.search);
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  // Keep local search input synced if filters are cleared externally
  useEffect(() => {
    if (filters.search !== searchInput) {
      setSearchInput(filters.search);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.search]);

  // Debounce search filter updates (140ms) so typing stays instant in large workspaces
  useEffect(() => {
    if (searchInput === filtersRef.current.search) return;
    const timer = window.setTimeout(() => {
      onChangeFilters({ ...filtersRef.current, search: searchInput });
    }, 140);
    return () => window.clearTimeout(timer);
  }, [searchInput, onChangeFilters]);

  // Subscribe to scan progress locally inside TopBar so App never re-renders on progress ticks
  useEffect(() => {
    if (!isScanning) {
      setScanProgress(null);
      return;
    }
    if (typeof window.kimp === 'undefined') return;
    return window.kimp.onScanProgress((payload) => {
      setScanProgress(payload);
    });
  }, [isScanning]);

  const designerCodes = Array.from(
    new Set([...(hierarchy?.allDesigners ?? []), ...Object.keys(designerMappings)])
  ).sort();

  return (
    <header className="shrink-0 bg-[#f8fbfa] px-7 pb-4 pt-5">
      {/* Row 1: Breadcrumbs & Refresh */}
      <div className="mb-3.5 flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {onBackToSearch && (
            <button
              type="button"
              onClick={onBackToSearch}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-[8px] bg-[#e2f2ef] px-2.5 py-1 text-xs font-bold text-[#055949] transition-colors hover:bg-[#1a9383] hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to results
            </button>
          )}
          <nav aria-label="Breadcrumb" className="flex min-w-0 flex-wrap items-center gap-1">
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <React.Fragment key={`${crumb.label}-${idx}`}>
                {idx > 0 && (
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#a4a7aa]" />
                )}
                {isLast || !crumb.onClick ? (
                  <span
                    className="max-w-[340px] truncate rounded-[8px] bg-[#e2f2ef] px-2.5 py-1 text-sm font-bold text-[#055949]"
                    title={crumb.label}
                  >
                    {crumb.label}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={crumb.onClick}
                    className="max-w-[220px] truncate rounded-[8px] px-2.5 py-1 text-sm font-semibold text-[#4c5f5c] transition-colors hover:bg-[#e8eded] hover:text-[#055949]"
                    title={crumb.label}
                  >
                    {crumb.label}
                  </button>
                )}
              </React.Fragment>
            );
          })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {isScanning && (
            <span className="inline-flex items-center gap-2 rounded-[8px] bg-[#e2f2ef] px-3 py-1.5 text-xs font-bold tabular-nums text-[#055949]">
              <span className="h-2 w-2 rounded-full bg-[#1a9383] animate-pulse" />
              {scanProgress && scanProgress.scannedFiles > 0
                ? `Indexing ${scanProgress.scannedFiles} files…`
                : 'Scanning workspace…'}
            </span>
          )}

          <button
            type="button"
            onClick={onUploadFiles}
            title="Upload files anywhere into a project"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-[10px] bg-[#1a9383] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#167e70]"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload Files
          </button>

          <button
            type="button"
            onClick={onImportZip}
            title="Import & analyze a ZIP archive"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-[10px] bg-[#055949] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#076e5a]"
          >
            <FileArchive className="h-3.5 w-3.5" />
            Import ZIP
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isScanning}
            title="Rescan workspace"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-[10px] bg-[#eef2f2] px-3.5 py-1.5 text-xs font-semibold text-[#0d211e] transition-colors hover:bg-[#e2eae9]"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#1a9383] ${isScanning ? 'animate-spin' : ''}`} />
            {isScanning ? 'Syncing…' : 'Sync'}
          </button>
        </div>
      </div>

      {/* Minimal solid-color scanning progress bar */}
      {isScanning && (
        <div className="mb-3 h-1 w-full overflow-hidden rounded-full bg-[#eef2f2]">
          <div className="h-full w-2/5 rounded-full bg-[#1a9383] animate-pulse" />
        </div>
      )}

      {/* Row 2: Global Search & Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        {/* Global Search Input */}
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#a4a7aa]" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search clients, projects, filenames, designers…"
            className="h-10 w-full rounded-[10px] bg-[#eef2f2] pl-10 pr-9 text-sm font-medium text-[#0d211e] placeholder-[#7f8c8a] transition-colors focus:bg-white"
          />
          {searchInput && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setSearchInput('');
                onChangeFilters({ ...filters, search: '' });
              }}
              className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-[6px] bg-[#dce5e4] text-[#4c5f5c] transition-colors hover:bg-[#1a9383] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Designer Filter */}
        <CustomSelect
          ariaLabel="Filter by Designer"
          value={filters.designer}
          placeholder="All Designers"
          icon={<User className="h-3.5 w-3.5" />}
          options={designerCodes.map((code) => ({
            value: code,
            badge: code,
            label: designerMappings[code] ? designerMappings[code] : '',
          }))}
          onChange={(designer) => onChangeFilters({ ...filters, designer })}
        />

        {/* File Type Filter */}
        <CustomSelect
          ariaLabel="Filter by File Type"
          value={filters.fileType}
          placeholder="All File Types"
          icon={<FileCode2 className="h-3.5 w-3.5" />}
          options={(hierarchy?.allExtensions ?? []).map((ext) => ({
            value: ext,
            label: `.${ext.toLowerCase()}`,
          }))}
          onChange={(fileType) => onChangeFilters({ ...filters, fileType })}
        />

        {/* Date Filter (Custom Calendar Popover) */}
        <CalendarPopover
          value={filters.date}
          availableDates={hierarchy?.allDates ?? []}
          onChange={(date) => onChangeFilters({ ...filters, date })}
        />

        {filtersActive && (
          <button
            type="button"
            onClick={() =>
              onChangeFilters({ search: '', designer: '', fileType: '', date: '' })
            }
            className="inline-flex h-10 items-center gap-1.5 rounded-[8px] bg-[#055949] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#1a9383]"
          >
            <X className="h-3.5 w-3.5" />
            Clear
          </button>
        )}
      </div>
    </header>
  );
};

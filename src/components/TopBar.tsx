import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  ChevronDown,
  Search,
  X,
  RefreshCw,
  Calendar,
  FileCode2,
  User,
} from 'lucide-react';
import { FilterState, ScanProgressPayload, WorkspaceHierarchy } from '../shared/types';
import { hasActiveFilters } from '../shared/hierarchy';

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
}

export const TopBar: React.FC<TopBarProps> = ({
  breadcrumbs,
  hierarchy,
  filters,
  designerMappings,
  isScanning,
  onChangeFilters,
  onRefresh,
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
    <header className="shrink-0 bg-[#f4f6f6] px-7 pb-4 pt-5">
      {/* Row 1: Breadcrumbs & Refresh */}
      <div className="mb-3.5 flex items-center justify-between gap-4">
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
            onClick={onRefresh}
            disabled={isScanning}
            title="Rescan workspace"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-[8px] bg-[#e8eded] px-3 py-1.5 text-xs font-semibold text-[#0d211e] transition-colors hover:bg-[#dce5e4]"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#1a9383] ${isScanning ? 'animate-spin' : ''}`} />
            {isScanning ? 'Syncing…' : 'Sync'}
          </button>
        </div>
      </div>

      {/* Minimal solid-color scanning progress bar */}
      {isScanning && (
        <div className="mb-3 h-1 w-full overflow-hidden rounded-full bg-[#e8eded]">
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
            className="h-10 w-full rounded-[8px] bg-[#e8eded] pl-10 pr-9 text-sm font-medium text-[#0d211e] placeholder-[#7f8c8a] transition-colors focus:bg-white"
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
        <div className="relative flex items-center">
          <User
            className={`pointer-events-none absolute left-3 h-3.5 w-3.5 ${
              filters.designer ? 'text-white' : 'text-[#1a9383]'
            }`}
          />
          <select
            aria-label="Filter by Designer"
            value={filters.designer}
            onChange={(e) => onChangeFilters({ ...filters, designer: e.target.value })}
            className={`h-10 cursor-pointer rounded-[8px] pl-8 pr-8 text-xs font-semibold transition-colors ${
              filters.designer
                ? 'bg-[#1a9383] text-white'
                : 'bg-[#e8eded] text-[#0d211e] hover:bg-[#dce5e4]'
            }`}
          >
            <option value="" className="bg-white text-[#0d211e]">
              All Designers
            </option>
            {designerCodes.map((code) => (
              <option key={code} value={code} className="bg-white text-[#0d211e]">
                {code} {designerMappings[code] ? `— ${designerMappings[code]}` : ''}
              </option>
            ))}
          </select>
          <ChevronDown
            className={`pointer-events-none absolute right-2.5 h-3.5 w-3.5 ${
              filters.designer ? 'text-white' : 'text-[#a4a7aa]'
            }`}
          />
        </div>

        {/* File Type Filter */}
        <div className="relative flex items-center">
          <FileCode2
            className={`pointer-events-none absolute left-3 h-3.5 w-3.5 ${
              filters.fileType ? 'text-white' : 'text-[#1a9383]'
            }`}
          />
          <select
            aria-label="Filter by File Type"
            value={filters.fileType}
            onChange={(e) => onChangeFilters({ ...filters, fileType: e.target.value })}
            className={`h-10 cursor-pointer rounded-[8px] pl-8 pr-8 text-xs font-semibold transition-colors ${
              filters.fileType
                ? 'bg-[#1a9383] text-white'
                : 'bg-[#e8eded] text-[#0d211e] hover:bg-[#dce5e4]'
            }`}
          >
            <option value="" className="bg-white text-[#0d211e]">
              All File Types
            </option>
            {(hierarchy?.allExtensions ?? []).map((ext) => (
              <option key={ext} value={ext} className="bg-white text-[#0d211e]">
                .{ext.toLowerCase()} ({ext})
              </option>
            ))}
          </select>
          <ChevronDown
            className={`pointer-events-none absolute right-2.5 h-3.5 w-3.5 ${
              filters.fileType ? 'text-white' : 'text-[#a4a7aa]'
            }`}
          />
        </div>

        {/* Date Filter */}
        <div className="relative flex items-center">
          <Calendar
            className={`pointer-events-none absolute left-3 h-3.5 w-3.5 ${
              filters.date ? 'text-white' : 'text-[#1a9383]'
            }`}
          />
          <select
            aria-label="Filter by Date"
            value={filters.date}
            onChange={(e) => onChangeFilters({ ...filters, date: e.target.value })}
            className={`h-10 cursor-pointer rounded-[8px] pl-8 pr-8 text-xs font-semibold transition-colors ${
              filters.date
                ? 'bg-[#1a9383] text-white'
                : 'bg-[#e8eded] text-[#0d211e] hover:bg-[#dce5e4]'
            }`}
          >
            <option value="" className="bg-white text-[#0d211e]">
              All Dates
            </option>
            {(hierarchy?.allDates ?? []).map((d) => (
              <option key={d.dateStr} value={d.dateStr} className="bg-white text-[#0d211e]">
                {d.dateStr}
              </option>
            ))}
          </select>
          <ChevronDown
            className={`pointer-events-none absolute right-2.5 h-3.5 w-3.5 ${
              filters.date ? 'text-white' : 'text-[#a4a7aa]'
            }`}
          />
        </div>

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

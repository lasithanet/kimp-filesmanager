import React from 'react';
import { FolderOpen, Clock, Layers, Sparkles, FolderTree } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

interface WelcomeScreenProps {
  recentDirs: string[];
  errorMessage?: string | null;
  onSelectRootFolder: () => void;
  onOpenRecentDir: (dir: string) => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  recentDirs,
  errorMessage,
  onSelectRootFolder,
  onOpenRecentDir,
}) => {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#f8fbfa] p-8">
      <div className="w-full max-w-[680px] rounded-[12px] bg-white p-10">
        <div className="mb-8 flex flex-col items-start gap-5">
          <BrandLogo className="h-11 w-auto" />
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#0d211e]">
              Creative Asset &amp; Client File Manager
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#4c5f5c]">
              Select your local design workspace to automatically parse structured client assets
              into visual Client, Project, Date, Version, and Revision hierarchies with live
              folder sync and one-click organization.
            </p>
          </div>
        </div>

        {errorMessage && (
          <div className="mb-6 rounded-[12px] bg-[#ffe6e6] px-4 py-3 text-sm font-medium text-[#9e1d23]">
            {errorMessage}
          </div>
        )}

        <div className="mb-8 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onSelectRootFolder}
            className="inline-flex items-center gap-2.5 rounded-[8px] bg-[#1a9383] px-6 py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#26a69a]"
          >
            <FolderOpen className="h-4 w-4" />
            Select Root Folder
          </button>
        </div>

        {/* Capabilities Highlight Strip */}
        <div className="mb-8 grid grid-cols-3 gap-3">
          <div className="rounded-[12px] bg-[#f4f6f6] p-4">
            <Layers className="mb-2 h-5 w-5 text-[#1a9383]" />
            <p className="text-xs font-bold text-[#0d211e]">Smart Filename Parser</p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#5d6b69]">
              Right-to-left parsing keeps hyphens &amp; apostrophes in project names intact.
            </p>
          </div>
          <div className="rounded-[12px] bg-[#f4f6f6] p-4">
            <FolderTree className="mb-2 h-5 w-5 text-[#1a9383]" />
            <p className="text-xs font-bold text-[#0d211e]">One-Click File Organizer</p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#5d6b69]">
              Sort loose assets into extension folders safely with instant undo.
            </p>
          </div>
          <div className="rounded-[12px] bg-[#f4f6f6] p-4">
            <Sparkles className="mb-2 h-5 w-5 text-[#1a9383]" />
            <p className="text-xs font-bold text-[#0d211e]">Naming Assistant</p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#5d6b69]">
              Drop unformatted files to rename &amp; auto-bump versions in one step.
            </p>
          </div>
        </div>

        {/* Recent Workspaces */}
        {recentDirs.length > 0 && (
          <div>
            <p className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5d6b69]">
              <Clock className="h-3.5 w-3.5 text-[#a4a7aa]" />
              Recent Workspaces
            </p>
            <div className="space-y-2">
              {recentDirs.map((dir) => {
                const name = dir.split(/[\\/]/).filter(Boolean).pop() ?? dir;
                return (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => onOpenRecentDir(dir)}
                    className="flex w-full items-center justify-between gap-3 rounded-[8px] bg-[#e8eded] px-4 py-3 text-left transition-colors hover:bg-[#e2f2ef]"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <FolderOpen className="h-4 w-4 shrink-0 text-[#1a9383]" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold text-[#0d211e]">
                          {name}
                        </span>
                        <span className="block truncate text-[11px] text-[#5d6b69]">{dir}</span>
                      </span>
                    </span>
                    <span className="shrink-0 rounded-[6px] bg-white px-2.5 py-1 text-xs font-bold text-[#055949]">
                      Open
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

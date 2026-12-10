import React, { useMemo } from 'react';
import { Folder } from 'lucide-react';
import { ScannedFile } from '../shared/types';
import { FormatChip } from './FormatTile';

interface UncategorizedFolderCardProps {
  files: ScannedFile[];
  subtitle?: string;
  onOpen: () => void;
}

export const UncategorizedFolderCard: React.FC<UncategorizedFolderCardProps> = ({
  files,
  subtitle = 'Files not in standard naming',
  onOpen,
}) => {
  const extensions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of files) {
      const ext = (f.extensionUpper || f.extension || '').trim().toUpperCase();
      if (!ext) continue;
      counts.set(ext, (counts.get(ext) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([ext]) => ext)
      .slice(0, 4);
  }, [files]);

  if (files.length === 0) return null;

  return (
    <div
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
      className="group flex cursor-pointer flex-col justify-between rounded-[12px] bg-white p-5 transition-colors duration-150 hover:bg-[#edf7f5]"
    >
      <div>
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#fff3d6] text-[#946200] transition-colors group-hover:bg-[#1a9383] group-hover:text-white">
            <Folder className="h-5 w-5" />
          </div>
          <span className="rounded-[8px] bg-[#fff3d6] px-2.5 py-1 text-xs font-extrabold text-[#946200]">
            Naming Review
          </span>
        </div>

        <h3 className="text-lg font-extrabold text-[#0d211e] group-hover:text-[#055949]">
          Uncategorized Files
        </h3>
        <p className="mt-0.5 text-xs font-medium text-[#5d6b69]">{subtitle}</p>

        <div className="mt-4 flex items-center justify-between rounded-[8px] bg-[#f4f6f6] px-3 py-2 transition-colors group-hover:bg-white">
          <span className="text-xs font-semibold text-[#5d6b69]">Files in folder</span>
          <span className="text-base font-extrabold tabular-nums text-[#055949]">
            {files.length}
          </span>
        </div>
      </div>

      {extensions.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-1">
          {extensions.map((ext) => (
            <FormatChip key={ext} extensionUpper={ext} />
          ))}
        </div>
      )}
    </div>
  );
};

import React from 'react';
import { CheckSquare, GripVertical, Trash2, X } from 'lucide-react';
import { ScannedFile } from '../shared/types';
import { startNativeDragFiles } from '../utils/nativeDrag';

interface SelectionBarProps {
  selectedFiles: ScannedFile[];
  totalCount: number;
  onSelectAll: () => void;
  onClear: () => void;
  onMoveToTrash?: (files: ScannedFile[]) => void;
}

export const SelectionBar: React.FC<SelectionBarProps> = ({
  selectedFiles,
  totalCount,
  onSelectAll,
  onClear,
  onMoveToTrash,
}) => {
  if (selectedFiles.length === 0) return null;

  const count = selectedFiles.length;
  const allSelected = count >= totalCount && totalCount > 0;

  const handleDragStart = (e: React.DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    startNativeDragFiles(selectedFiles);
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] bg-[#055949] px-4 py-2.5 text-white">
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#1a9383] px-2.5 py-1 text-xs font-extrabold tabular-nums text-white">
          <CheckSquare className="h-3.5 w-3.5" />
          {count} {count === 1 ? 'file' : 'files'} selected
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          draggable
          onDragStart={handleDragStart}
          className="inline-flex cursor-grab items-center gap-1.5 rounded-[8px] bg-[#1a9383] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#26a69a] active:cursor-grabbing"
          title="Drag selected files outside the app"
        >
          <GripVertical className="h-3.5 w-3.5" />
          Drag {count === 1 ? 'File' : `${count} Files`} Out
        </button>

        {onMoveToTrash && (
          <button
            type="button"
            onClick={() => onMoveToTrash(selectedFiles)}
            className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#b5232a] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#9e1d23]"
            title="Move selected files to Recycle Bin"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Move to Recycle Bin
          </button>
        )}

        {!allSelected && totalCount > 1 && (
          <button
            type="button"
            onClick={onSelectAll}
            className="rounded-[8px] bg-white/10 px-2.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-white/20"
          >
            Select All ({totalCount})
          </button>
        )}

        <button
          type="button"
          onClick={onClear}
          aria-label="Clear selection"
          className="inline-flex items-center gap-1 rounded-[8px] bg-white/10 px-2.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-white/20"
        >
          <X className="h-3.5 w-3.5" />
          Clear
        </button>
      </div>
    </div>
  );
};

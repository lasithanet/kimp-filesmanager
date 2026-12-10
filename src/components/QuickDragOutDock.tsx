import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, GripVertical } from 'lucide-react';
import { ScannedFile } from '../shared/types';
import { getFileDockCategory } from '../shared/parser';
import { startNativeDragFiles } from '../utils/nativeDrag';

interface ExtensionGroup {
  ext: string;
  files: ScannedFile[];
}

interface QuickDragOutDockProps {
  files: ScannedFile[];
  activeExtension: string;
  onToggleExtension: (ext: string) => void;
}

export const QuickDragOutDock: React.FC<QuickDragOutDockProps> = ({
  files,
  activeExtension,
  onToggleExtension,
}) => {
  const [draggingKey, setDraggingKey] = useState<string | null>(null);

  useEffect(() => {
    if (!draggingKey) return;
    const clear = () => setDraggingKey(null);
    window.addEventListener('pointerup', clear);
    window.addEventListener('dragend', clear);
    window.addEventListener('blur', clear);
    const timer = window.setTimeout(clear, 1500);
    return () => {
      window.removeEventListener('pointerup', clear);
      window.removeEventListener('dragend', clear);
      window.removeEventListener('blur', clear);
      window.clearTimeout(timer);
    };
  }, [draggingKey]);

  const extensionGroups = useMemo<ExtensionGroup[]>(() => {
    const map = new Map<string, ScannedFile[]>();
    for (const file of files) {
      const ext = getFileDockCategory(file);
      if (!ext) continue;
      const list = map.get(ext);
      if (list) {
        list.push(file);
      } else {
        map.set(ext, [file]);
      }
    }
    return Array.from(map.entries())
      .map(([ext, groupFiles]) => ({ ext, files: groupFiles }))
      .sort((a, b) => {
        if (b.files.length !== a.files.length) return b.files.length - a.files.length;
        return a.ext.localeCompare(b.ext);
      });
  }, [files]);

  if (extensionGroups.length === 0) return null;

  const showAllCapsule = extensionGroups.length >= 2;

  const handleDragStart = (
    e: React.DragEvent<HTMLButtonElement>,
    key: string,
    targetFiles: ScannedFile[]
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (targetFiles.length === 0) return;

    setDraggingKey(key);
    startNativeDragFiles(targetFiles, key);
  };

  return (
    <div
      className="inline-flex max-w-full flex-wrap items-center justify-end gap-2 rounded-[10px] bg-[#e8eded] px-2.5 py-1.5"
      aria-label="Quick drag-out dock"
    >
      <span className="inline-flex select-none items-center gap-1 pl-1 pr-0.5 text-xs font-bold text-[#a4a7aa]">
        <ArrowUpRight className="h-3.5 w-3.5" />
        Drag out
      </span>

      {extensionGroups.map(({ ext, files: groupFiles }) => {
        const isActive = activeExtension === ext;
        const isDragging = draggingKey === ext;
        const count = groupFiles.length;

        return (
          <button
            key={ext}
            type="button"
            draggable
            onDragStart={(e) => handleDragStart(e, ext, groupFiles)}
            onDragEnd={() => setDraggingKey(null)}
            onClick={() => onToggleExtension(isActive ? '' : ext)}
            title={
              ext === 'MOCKUP'
                ? `Drag anywhere outside the app to drop all ${count} Mockup ${
                    count === 1 ? 'file' : 'files'
                  } (Click to filter)`
                : ext === 'PACKAGES'
                ? `Drag anywhere outside the app to drop all ${count} Package ${
                    count === 1 ? 'file' : 'files'
                  } (Click to filter)`
                : `Drag anywhere outside the app to drop all ${count} .${ext} ${
                    count === 1 ? 'file' : 'files'
                  } (Click to filter)`
            }
            className={`group inline-flex min-h-[36px] select-none items-center gap-2 rounded-[8px] border-0 px-3 py-2 text-xs font-extrabold tracking-wide outline-none transition-all duration-150 focus:outline-none ${
              isDragging ? 'cursor-grabbing opacity-70' : 'cursor-grab hover:-translate-y-0.5'
            } ${
              isActive
                ? 'bg-[#055949] text-white hover:bg-[#1a9383]'
                : 'bg-white text-[#055949] hover:bg-[#1a9383] hover:text-white'
            }`}
          >
            <GripVertical
              className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                isActive
                  ? 'text-white/85'
                  : 'text-[#a4a7aa] group-hover:text-white/90'
              }`}
            />
            <span>{ext}</span>
            <span
              className={`inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums leading-none text-white transition-colors ${
                isActive
                  ? 'bg-[#1a9383] group-hover:bg-[#055949]'
                  : 'bg-[#1a9383] group-hover:bg-[#055949]'
              }`}
            >
              {count}
            </span>
          </button>
        );
      })}

      {showAllCapsule && (
        <button
          type="button"
          draggable
          onDragStart={(e) => handleDragStart(e, 'ALL', files)}
          onDragEnd={() => setDraggingKey(null)}
          onClick={() => onToggleExtension('')}
          title={`Drag anywhere outside the app to drop all ${files.length} files${
            activeExtension ? ' (Click to show all)' : ''
          }`}
          className={`group inline-flex min-h-[36px] select-none items-center gap-2 rounded-[8px] border-0 px-3 py-2 text-xs font-extrabold tracking-wide outline-none transition-all duration-150 focus:outline-none ${
            draggingKey === 'ALL'
              ? 'cursor-grabbing opacity-70'
              : 'cursor-grab hover:-translate-y-0.5'
          } bg-white text-[#055949] hover:bg-[#1a9383] hover:text-white`}
        >
          <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#a4a7aa] transition-colors group-hover:text-white/90" />
          <span>ALL</span>
          <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-[#1a9383] px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums leading-none text-white transition-colors group-hover:bg-[#055949]">
            {files.length}
          </span>
        </button>
      )}
    </div>
  );
};

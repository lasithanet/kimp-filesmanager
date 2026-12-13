import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  CheckSquare,
  ExternalLink,
  FolderOpen,
  Copy,
  Link2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ScannedFile } from '../shared/types';
import { FileContextSelection } from '../hooks/useFileSelection';

export interface ContextMenuState {
  x: number;
  y: number;
  file: ScannedFile;
  selection?: FileContextSelection;
}

interface ContextMenuProps {
  menu: ContextMenuState | null;
  onClose: () => void;
  onOpenFile: (file: ScannedFile) => void;
  onRevealInExplorer: (file: ScannedFile) => void;
  onCopyFormattedName: (files: ScannedFile[]) => void;
  onCopyFilePath: (files: ScannedFile[]) => void;
  onOpenNamingAssistant: (file: ScannedFile) => void;
  onMoveToTrash: (files: ScannedFile[]) => void;
}

export const ContextMenu: React.FC<ContextMenuProps> = ({
  menu,
  onClose,
  onOpenFile,
  onRevealInExplorer,
  onCopyFormattedName,
  onCopyFilePath,
  onOpenNamingAssistant,
  onMoveToTrash,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 });

  useLayoutEffect(() => {
    if (!menu) return;
    const width = menuRef.current?.offsetWidth ?? 276;
    const height = menuRef.current?.offsetHeight ?? 280;
    const pad = 12;
    const left = Math.min(menu.x, window.innerWidth - width - pad);
    const top = Math.min(menu.y, window.innerHeight - height - pad);
    setPos({ left: Math.max(pad, left), top: Math.max(pad, top) });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const handleClick = () => onClose();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', handleClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handleClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menu, onClose]);

  if (!menu) return null;

  const { file, selection } = menu;
  const isPartOfMultiSelection =
    Boolean(selection) &&
    selection!.selectedFiles.length > 1 &&
    selection!.selectedFiles.some((f) => f.id === file.id);
  const targetFiles = isPartOfMultiSelection ? selection!.selectedFiles : [file];
  const isMulti = targetFiles.length > 1;
  const canSelectAll =
    Boolean(selection) &&
    selection!.totalCount > 1 &&
    selection!.selectedFiles.length < selection!.totalCount;
  const hasSelection = Boolean(selection) && selection!.selectedFiles.length > 0;

  return (
    <div
      ref={menuRef}
      style={{ left: pos.left, top: pos.top }}
      onMouseDown={(e) => e.stopPropagation()}
      className="fixed z-50 w-[280px] rounded-[12px] bg-[#0b2420] p-2 text-white"
    >
      {isMulti && (
        <div className="mb-1 px-3 py-1 text-[11px] font-extrabold tracking-wide text-[#80cbc4]">
          {targetFiles.length} files selected
        </div>
      )}

      <div className="space-y-0.5">
        {!isMulti && (
          <>
            <button
              type="button"
              onClick={() => {
                onOpenFile(file);
                onClose();
              }}
              className="flex w-full items-center gap-2.5 rounded-[8px] px-3 py-2 text-left text-xs font-semibold text-white transition-colors hover:bg-[#1a9383]"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#80cbc4]" />
              Open File
            </button>

            <button
              type="button"
              onClick={() => {
                onRevealInExplorer(file);
                onClose();
              }}
              className="flex w-full items-center gap-2.5 rounded-[8px] px-3 py-2 text-left text-xs font-semibold text-white transition-colors hover:bg-[#1a9383]"
            >
              <FolderOpen className="h-3.5 w-3.5 text-[#80cbc4]" />
              Reveal in Explorer / Finder
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => {
            onCopyFormattedName(targetFiles);
            onClose();
          }}
          className="flex w-full items-center gap-2.5 rounded-[8px] px-3 py-2 text-left text-xs font-semibold text-white transition-colors hover:bg-[#1a9383]"
        >
          <Copy className="h-3.5 w-3.5 text-[#80cbc4]" />
          {isMulti ? `Copy ${targetFiles.length} Formatted Names` : 'Copy Formatted Name'}
        </button>

        <button
          type="button"
          onClick={() => {
            onCopyFilePath(targetFiles);
            onClose();
          }}
          className="flex w-full items-center gap-2.5 rounded-[8px] px-3 py-2 text-left text-xs font-semibold text-white transition-colors hover:bg-[#1a9383]"
        >
          <Link2 className="h-3.5 w-3.5 text-[#80cbc4]" />
          {isMulti ? `Copy ${targetFiles.length} File Paths` : 'Copy File Path'}
        </button>
      </div>

      {(canSelectAll || hasSelection) && (
        <div className="mt-1.5 space-y-0.5">
          {canSelectAll && (
            <button
              type="button"
              onClick={() => {
                selection!.onSelectAll();
                onClose();
              }}
              className="flex w-full items-center gap-2.5 rounded-[8px] px-3 py-2 text-left text-xs font-semibold text-white transition-colors hover:bg-[#1a9383]"
            >
              <CheckSquare className="h-3.5 w-3.5 text-[#80cbc4]" />
              Select All ({selection!.totalCount})
            </button>
          )}
          {hasSelection && (
            <button
              type="button"
              onClick={() => {
                selection!.onClearSelection();
                onClose();
              }}
              className="flex w-full items-center gap-2.5 rounded-[8px] px-3 py-2 text-left text-xs font-semibold text-[#c5d6d3] transition-colors hover:bg-[#1a9383] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              Clear Selection
            </button>
          )}
        </div>
      )}

      <div className="mt-1.5 space-y-0.5">
        {!isMulti && (
          <button
            type="button"
            onClick={() => {
              onOpenNamingAssistant(file);
              onClose();
            }}
            className="flex w-full items-center gap-2.5 rounded-[8px] px-3 py-2 text-left text-xs font-semibold text-[#80cbc4] transition-colors hover:bg-[#1a9383] hover:text-white"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Rename with Naming Assistant
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            onMoveToTrash(targetFiles);
            onClose();
          }}
          className="flex w-full items-center gap-2.5 rounded-[8px] px-3 py-2 text-left text-xs font-semibold text-[#ff9aa0] transition-colors hover:bg-[#b5232a] hover:text-white"
        >
          <Trash2 className="h-3.5 w-3.5" />
          {isMulti ? `Move ${targetFiles.length} Files to Recycle Bin` : 'Move to Recycle Bin'}
        </button>
      </div>
    </div>
  );
};

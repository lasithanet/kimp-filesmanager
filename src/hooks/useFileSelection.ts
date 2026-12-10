import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScannedFile } from '../shared/types';

export interface FileSelectionState {
  selectedIds: Set<string>;
  selectedFiles: ScannedFile[];
  selectedCount: number;
  isSelected: (fileId: string) => boolean;
  handleCardClick: (e: React.MouseEvent, file: ScannedFile) => void;
  getDragFiles: (draggedFile: ScannedFile) => ScannedFile[];
  selectAll: () => void;
  clearSelection: () => void;
}

/**
 * Explorer-style file selection hook supporting:
 * - Click to select single file
 * - Ctrl/Cmd + Click to toggle file in selection
 * - Shift + Click for range selection
 * - Ctrl/Cmd + A to select all visible files, Escape to clear
 * - Dragging any selected file drags all selected files together
 */
export function useFileSelection(
  visibleFiles: ScannedFile[],
  resetKey?: string
): FileSelectionState {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const lastAnchorIdRef = useRef<string | null>(null);

  // Clear selection when navigating to a new folder/date view
  useEffect(() => {
    setSelectedIds(new Set());
    lastAnchorIdRef.current = null;
  }, [resetKey]);

  // Prune IDs that are no longer visible (e.g. after filtering or deletion)
  useEffect(() => {
    if (selectedIds.size === 0) return;
    const validIds = new Set(visibleFiles.map((f) => f.id));
    let changed = false;
    const next = new Set<string>();
    for (const id of selectedIds) {
      if (validIds.has(id)) {
        next.add(id);
      } else {
        changed = true;
      }
    }
    if (changed) {
      setSelectedIds(next);
    }
  }, [visibleFiles, selectedIds]);

  const selectAll = useCallback(() => {
    setSelectedIds(new Set(visibleFiles.map((f) => f.id)));
  }, [visibleFiles]);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
    lastAnchorIdRef.current = null;
  }, []);

  // Keyboard shortcuts: Ctrl/Cmd+A to select all, Escape to clear selection
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditing) return;

      if (e.key === 'Escape' && selectedIds.size > 0) {
        setSelectedIds(new Set());
        lastAnchorIdRef.current = null;
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && visibleFiles.length > 0) {
        e.preventDefault();
        setSelectedIds(new Set(visibleFiles.map((f) => f.id)));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visibleFiles, selectedIds.size]);

  const handleCardClick = useCallback(
    (e: React.MouseEvent, file: ScannedFile) => {
      const isToggle = e.ctrlKey || e.metaKey;
      const isRange = e.shiftKey;

      if (isRange && lastAnchorIdRef.current) {
        const anchorIdx = visibleFiles.findIndex((f) => f.id === lastAnchorIdRef.current);
        const currentIdx = visibleFiles.findIndex((f) => f.id === file.id);
        if (anchorIdx !== -1 && currentIdx !== -1) {
          const [start, end] =
            anchorIdx <= currentIdx ? [anchorIdx, currentIdx] : [currentIdx, anchorIdx];
          setSelectedIds((prev) => {
            const next = isToggle ? new Set(prev) : new Set<string>();
            for (let i = start; i <= end; i++) {
              next.add(visibleFiles[i].id);
            }
            return next;
          });
          return;
        }
      }

      if (isToggle) {
        lastAnchorIdRef.current = file.id;
        setSelectedIds((prev) => {
          const next = new Set(prev);
          if (next.has(file.id)) {
            next.delete(file.id);
          } else {
            next.add(file.id);
          }
          return next;
        });
        return;
      }

      lastAnchorIdRef.current = file.id;
      setSelectedIds(new Set([file.id]));
    },
    [visibleFiles]
  );

  const selectedFiles = useMemo(() => {
    if (selectedIds.size === 0) return [];
    return visibleFiles.filter((f) => selectedIds.has(f.id));
  }, [visibleFiles, selectedIds]);

  const isSelected = useCallback(
    (fileId: string) => selectedIds.has(fileId),
    [selectedIds]
  );

  const getDragFiles = useCallback(
    (draggedFile: ScannedFile): ScannedFile[] => {
      if (selectedIds.has(draggedFile.id) && selectedFiles.length > 1) {
        return selectedFiles;
      }
      return [draggedFile];
    },
    [selectedIds, selectedFiles]
  );

  return {
    selectedIds,
    selectedFiles,
    selectedCount: selectedFiles.length,
    isSelected,
    handleCardClick,
    getDragFiles,
    selectAll,
    clearSelection,
  };
}

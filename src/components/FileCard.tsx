import React, { useEffect, useRef, useState } from 'react';
import { Check, MoreHorizontal, Sparkles } from './HugeIcons';
import { ScannedFile } from '../shared/types';
import {
  formatFileSize,
  formatRelativeDate,
  formatVersionRevisionBadge,
} from '../shared/parser';
import { startNativeDragFiles } from '../utils/nativeDrag';
import { renderPdfPageThumbnail } from '../utils/pdfThumb';
import { FormatChip, FormatTile } from './FormatTile';
import { DesignerBadge } from './Tooltip';

interface FileCardProps {
  file: ScannedFile;
  layout: 'grid' | 'list';
  designerMappings: Record<string, string>;
  onOpen: (file: ScannedFile) => void;
  onContextMenu: (e: React.MouseEvent, file: ScannedFile) => void;
  onOpenNamingAssistant?: (file: ScannedFile) => void;
  showHierarchySubtitle?: boolean;
  isSelected?: boolean;
  onSelectClick?: (e: React.MouseEvent, file: ScannedFile) => void;
  getDragFiles?: (file: ScannedFile) => ScannedFile[];
}

export const FileCard: React.FC<FileCardProps> = React.memo(({
  file,
  layout,
  designerMappings,
  onOpen,
  onContextMenu,
  onOpenNamingAssistant,
  showHierarchySubtitle = false,
  isSelected = false,
  onSelectClick,
  getDragFiles,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [pdfDataUrl, setPdfDataUrl] = useState<string | null>(null);
  const thumbImgRef = useRef<HTMLImageElement | null>(null);

  const isPdfOrAi = file.extension === 'pdf' || file.extension === 'ai';

  // Reset fallback state if file changes
  useEffect(() => {
    setImgFailed(false);
    setPdfDataUrl(null);
  }, [file.fullPath, file.mtimeMs]);

  // If OS/embedded thumbnail returned 404 for .pdf or .ai, render Page 1 via PDF.js
  useEffect(() => {
    if (!imgFailed || !isPdfOrAi || pdfDataUrl || typeof window.kimp === 'undefined') {
      return;
    }
    let cancelled = false;
    const rawUrl = window.kimp.getMediaUrl(file.fullPath, file.mtimeMs, false);
    const key = `${file.fullPath}|${file.mtimeMs}`;

    void renderPdfPageThumbnail(rawUrl, key).then((url) => {
      if (!cancelled && url) {
        setPdfDataUrl(url);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [imgFailed, isPdfOrAi, pdfDataUrl, file.fullPath, file.mtimeMs]);

  const showImage =
    file.isImagePreviewable &&
    (!imgFailed || Boolean(pdfDataUrl)) &&
    typeof window.kimp !== 'undefined';
  const thumbUrl = pdfDataUrl
    ? pdfDataUrl
    : showImage
      ? window.kimp.getMediaUrl(file.fullPath, file.mtimeMs, true)
      : '';

  const designerFull = file.parsed
    ? designerMappings[file.parsed.designerCode]
    : undefined;

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement | null)?.closest('button')) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    const filesToDrag = getDragFiles ? getDragFiles(file) : [file];
    startNativeDragFiles(filesToDrag, undefined, thumbImgRef.current);
  };

  if (layout === 'list') {
    return (
      <div
        data-file-card="true"
        draggable
        onDragStart={handleDragStart}
        onClick={(e) => onSelectClick?.(e, file)}
        onDoubleClick={() => onOpen(file)}
        onContextMenu={(e) => onContextMenu(e, file)}
        className={`card-cv-list group flex cursor-grab select-none items-center gap-4 rounded-[12px] px-4 py-3 transition-colors duration-150 active:cursor-grabbing ${
          isSelected
            ? 'bg-[#d8f1ec] hover:bg-[#cdebe5]'
            : 'bg-white hover:bg-[#edf7f5]'
        }`}
      >
        <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-[8px] bg-[#e8eded]">
          {showImage ? (
            <img
              ref={thumbImgRef}
              src={thumbUrl}
              alt={file.name}
              crossOrigin="anonymous"
              draggable={false}
              loading="lazy"
              decoding="async"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <FormatTile extensionUpper={file.extensionUpper} compact />
          )}
          {isSelected && (
            <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#1a9383] text-white">
              <Check className="h-2.5 w-2.5 stroke-[3]" />
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-sm font-semibold text-[#0d211e]" title={file.name}>
              {file.name}
            </p>
            {!file.parsed && (
              <span className="shrink-0 rounded-full bg-[#e8eded] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#5d6b69]">
                Uncategorized
              </span>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5d6b69]">
            {showHierarchySubtitle && file.parsed ? (
              <span>
                {file.parsed.clientName} · {file.parsed.projectName} · {file.parsed.dateStr}
              </span>
            ) : (
              <span className="truncate">{file.relativeParentDir || 'Root Directory'}</span>
            )}
            <span className="tabular-nums text-[#a4a7aa]">{formatFileSize(file.size)}</span>
            <span className="tabular-nums text-[#a4a7aa]">{formatRelativeDate(file.mtimeMs)}</span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {file.parsed ? (
            <>
              {file.parsed.dimensions && (
                <span className="rounded-[6px] bg-[#a4a7aa] px-2 py-0.5 text-[11px] font-bold tabular-nums text-white">
                  {file.parsed.dimensions}
                </span>
              )}
              {(file.parsed.version !== null || file.parsed.revision !== null) && (
                <span className="rounded-[8px] bg-[#e2f2ef] px-2.5 py-1 text-xs font-bold tabular-nums text-[#055949]">
                  {file.parsed.version !== null
                    ? formatVersionRevisionBadge(file.parsed.version, file.parsed.revision)
                    : `R${file.parsed.revision}`}
                </span>
              )}
              {file.parsed.designerCode && (
                <DesignerBadge code={file.parsed.designerCode} fullName={designerFull} />
              )}
            </>
          ) : (
            onOpenNamingAssistant && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenNamingAssistant(file);
                }}
                className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#1a9383] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#26a69a]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Name File
              </button>
            )
          )}
          <FormatChip extensionUpper={file.extensionUpper} />
          <button
            type="button"
            aria-label="File actions"
            onClick={(e) => {
              e.stopPropagation();
              onContextMenu(e, file);
            }}
            className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#eef2f2] text-[#4c5f5c] transition-colors hover:bg-[#1a9383] hover:text-white"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      data-file-card="true"
      draggable
      onDragStart={handleDragStart}
      onClick={(e) => onSelectClick?.(e, file)}
      onDoubleClick={() => onOpen(file)}
      onContextMenu={(e) => onContextMenu(e, file)}
      className={`card-cv-grid group flex cursor-grab select-none flex-col overflow-hidden rounded-[12px] transition-colors duration-150 active:cursor-grabbing ${
        isSelected
          ? 'bg-[#d8f1ec] hover:bg-[#cdebe5]'
          : 'bg-white hover:bg-[#f8fcfb]'
      }`}
    >
      {/* Preview Surface */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#e8eded]">
        {showImage ? (
          <img
            ref={thumbImgRef}
            src={thumbUrl}
            alt={file.name}
            crossOrigin="anonymous"
            draggable={false}
            loading="lazy"
            decoding="async"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
          />
        ) : (
          <FormatTile extensionUpper={file.extensionUpper} />
        )}

        {/* Top-left format badge / selected indicator */}
        {isSelected ? (
          <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-[6px] bg-[#1a9383] px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-white">
            <Check className="h-3 w-3 stroke-[3]" />
            {showImage ? file.extensionUpper : 'SELECTED'}
          </span>
        ) : (
          showImage && (
            <span className="absolute left-2.5 top-2.5 rounded-[6px] bg-[#0d211e]/80 px-2 py-0.5 text-[10px] font-bold tracking-wider text-white">
              {file.extensionUpper}
            </span>
          )
        )}

        {/* Top-right action button */}
        <button
          type="button"
          aria-label="File options"
          onClick={(e) => {
            e.stopPropagation();
            onContextMenu(e, file);
          }}
          className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#0d211e]/75 text-white opacity-0 transition-opacity duration-150 hover:bg-[#1a9383] group-hover:opacity-100"
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>

        {/* Version/Rev pill overlay for structured files */}
        {file.parsed && (file.parsed.version !== null || file.parsed.revision !== null) && (
          <span className="absolute bottom-2.5 left-2.5 rounded-[6px] bg-[#055949] px-2 py-0.5 text-[11px] font-bold tabular-nums text-white">
            {file.parsed.version !== null
              ? formatVersionRevisionBadge(file.parsed.version, file.parsed.revision)
              : `R${file.parsed.revision}`}
          </span>
        )}
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
        <div className="min-w-0">
          <p
            className="truncate text-[13px] font-semibold text-[#0d211e]"
            title={file.name}
          >
            {file.name}
          </p>
          {showHierarchySubtitle && file.parsed ? (
            <p className="mt-0.5 truncate text-[11px] font-medium text-[#5d6b69]">
              {file.parsed.clientName} / {file.parsed.projectName}
            </p>
          ) : (
            <p className="mt-0.5 truncate text-[11px] text-[#a4a7aa]">
              {formatFileSize(file.size)} · {formatRelativeDate(file.mtimeMs)}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          {file.parsed ? (
            <>
              <div className="flex items-center gap-1.5">
                {file.parsed.designerCode && (
                  <DesignerBadge code={file.parsed.designerCode} fullName={designerFull} />
                )}
                {file.parsed.dimensions && (
                  <span className="rounded-[6px] bg-[#a4a7aa] px-2 py-0.5 text-[10px] font-bold tabular-nums text-white">
                    {file.parsed.dimensions}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-medium tabular-nums text-[#a4a7aa]">
                {file.parsed.dateStr}
              </span>
            </>
          ) : (
            <>
              <FormatChip extensionUpper={file.extensionUpper} />
              {onOpenNamingAssistant && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenNamingAssistant(file);
                  }}
                  className="inline-flex items-center gap-1 rounded-[8px] bg-[#1a9383] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#26a69a]"
                >
                  <Sparkles className="h-3 w-3" />
                  Rename
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
});

import { ScannedFile } from '../shared/types';

let outboundDragActive = false;
let outboundResetTimer: number | null = null;
let listenersBound = false;

function clearOutboundDrag(): void {
  outboundDragActive = false;
  if (outboundResetTimer !== null) {
    window.clearTimeout(outboundResetTimer);
    outboundResetTimer = null;
  }
}

function ensureOutboundListeners(): void {
  if (listenersBound || typeof window === 'undefined') return;
  listenersBound = true;
  const reset = () => {
    // Delay slightly so a simultaneous drop event on the same tick still sees the flag
    window.setTimeout(clearOutboundDrag, 80);
  };
  window.addEventListener('pointerup', reset, true);
  window.addEventListener('mouseup', reset, true);
  window.addEventListener('dragend', reset, true);
  window.addEventListener('blur', reset, true);
}

/**
 * Returns true while an outbound native OS file drag started from inside Kimp
 * is in progress, so internal DropOverlays do not intercept it.
 */
export function isOutboundNativeDragActive(): boolean {
  return outboundDragActive;
}

export function markOutboundNativeDragStarted(): void {
  ensureOutboundListeners();
  outboundDragActive = true;
  if (outboundResetTimer !== null) {
    window.clearTimeout(outboundResetTimer);
  }
  // Safety fallback in case the OS ends the drag outside the window without firing pointerup
  outboundResetTimer = window.setTimeout(() => {
    outboundDragActive = false;
    outboundResetTimer = null;
  }, 4000);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Renders a crisp solid #1a9383 rounded pill drag-preview PNG data URL for Electron's
 * native webContents.startDrag({ icon }) API.
 */
export function createDragBadgeDataUrl(count: number, label: string): string {
  const text =
    label === 'ALL'
      ? `${count} ${count === 1 ? 'file' : 'files'}`
      : `${count} ${label} ${count === 1 ? 'file' : 'files'}`;

  const canvas = document.createElement('canvas');
  const height = 36;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const font = '700 13px "Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif';
  ctx.font = font;
  const textWidth = ctx.measureText(text).width;
  const width = Math.max(132, Math.ceil(34 + textWidth + 16));

  canvas.width = width;
  canvas.height = height;

  // Rounded pill background (#1a9383)
  ctx.fillStyle = '#1a9383';
  drawRoundedRect(ctx, 0, 0, width, height, 10);
  ctx.fill();

  // 6-dot grip icon on the left
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  const dotRadius = 1.4;
  const startX = 13;
  const startY = 12;
  for (let col = 0; col < 2; col++) {
    for (let row = 0; row < 3; row++) {
      ctx.beginPath();
      ctx.arc(startX + col * 5, startY + row * 6, dotRadius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Bold white label
  ctx.fillStyle = '#ffffff';
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 28, height / 2 + 0.5);

  return canvas.toDataURL('image/png');
}

const FORMAT_TILE_COLORS: Record<string, { bg: string; text: string }> = {
  AI: { bg: '#331a08', text: '#ff9a00' },
  PSD: { bg: '#061d36', text: '#31a8ff' },
  PRPROJ: { bg: '#1c0b38', text: '#c299ff' },
  AEP: { bg: '#100c36', text: '#9999ff' },
  PDF: { bg: '#4d1014', text: '#ff6b6b' },
  FIG: { bg: '#152b26', text: '#26a69a' },
  JPG: { bg: '#055949', text: '#ffffff' },
  JPEG: { bg: '#055949', text: '#ffffff' },
  PNG: { bg: '#1a9383', text: '#ffffff' },
  WEBP: { bg: '#1a9383', text: '#ffffff' },
  GIF: { bg: '#1a9383', text: '#ffffff' },
  SVG: { bg: '#331a08', text: '#ff9a00' },
  EPS: { bg: '#331a08', text: '#ff9a00' },
  INDD: { bg: '#3b0a24', text: '#ff4da6' },
  ZIP: { bg: '#332408', text: '#f5b841' },
};

function drawCountBadge(ctx: CanvasRenderingContext2D, size: number, totalCount: number): void {
  if (totalCount <= 1) return;
  const label = String(totalCount);
  const badgeFont = '800 12px "Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif';
  ctx.font = badgeFont;
  const textW = Math.ceil(ctx.measureText(label).width);
  const badgeH = 22;
  const badgeW = Math.max(22, textW + 12);
  const bx = size - badgeW - 5;
  const by = 5;

  ctx.fillStyle = '#1a9383';
  drawRoundedRect(ctx, bx, by, badgeW, badgeH, 11);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, bx + badgeW / 2, by + badgeH / 2 + 0.5);
}

function drawFormatTileSquare(
  ctx: CanvasRenderingContext2D,
  size: number,
  extUpper: string,
  totalCount: number
): void {
  const theme = FORMAT_TILE_COLORS[extUpper] ?? { bg: '#055949', text: '#ffffff' };

  ctx.save();
  drawRoundedRect(ctx, 0, 0, size, size, 12);
  ctx.clip();

  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, size, size);

  const label = `.${(extUpper || 'FILE').toLowerCase()}`;
  const fontSize = label.length > 5 ? 16 : 21;
  ctx.fillStyle = theme.text;
  ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, size / 2, size / 2 + 1);
  ctx.restore();

  drawCountBadge(ctx, size, totalCount);
}

/**
 * Renders a crisp 1:1 square thumbnail PNG data URL for Electron's native
 * webContents.startDrag({ icon }) API. Uses the live loaded <img> center-cropped
 * to 1:1 when available, falling back to a matching 1:1 format tile.
 */
export function createSquareThumbnailDragDataUrl(
  file: ScannedFile,
  previewImg?: HTMLImageElement | null,
  totalCount = 1
): string {
  const size = 84;
  const extUpper = (file.extensionUpper || 'FILE').toUpperCase();

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const hasLoadedImg =
    previewImg &&
    previewImg.complete &&
    previewImg.naturalWidth > 0 &&
    previewImg.naturalHeight > 0;

  if (hasLoadedImg) {
    try {
      ctx.save();
      drawRoundedRect(ctx, 0, 0, size, size, 12);
      ctx.clip();

      // Solid neutral backdrop for transparent PNGs/SVGs
      ctx.fillStyle = '#e8eded';
      ctx.fillRect(0, 0, size, size);

      // Center-crop (object-fit: cover) into 1:1 square
      const nw = previewImg.naturalWidth;
      const nh = previewImg.naturalHeight;
      const side = Math.min(nw, nh);
      const sx = (nw - side) / 2;
      const sy = (nh - side) / 2;
      ctx.drawImage(previewImg, sx, sy, side, side, 0, 0, size, size);
      ctx.restore();

      drawCountBadge(ctx, size, totalCount);

      const url = canvas.toDataURL('image/png');
      if (url.startsWith('data:image/png;base64,')) {
        return url;
      }
    } catch {
      // Fallback cleanly to format tile if canvas export fails
      ctx.clearRect(0, 0, size, size);
    }
  }

  drawFormatTileSquare(ctx, size, extUpper, totalCount);
  try {
    return canvas.toDataURL('image/png');
  } catch {
    return '';
  }
}

/**
 * Initiates a native OS drag-and-drop operation for one or more files,
 * allowing users to drop files directly into Windows Explorer, Finder,
 * Adobe apps, browsers, Slack, Discord, etc.
 */
export function startNativeDragFiles(
  files: ScannedFile[],
  customGroupLabel?: string,
  previewImg?: HTMLImageElement | null
): void {
  if (files.length === 0) return;
  if (typeof window.kimp?.startNativeFileDrag !== 'function') return;

  const seen = new Set<string>();
  const uniqueFiles: ScannedFile[] = [];
  for (const f of files) {
    if (!f.fullPath || seen.has(f.fullPath)) continue;
    seen.add(f.fullPath);
    uniqueFiles.push(f);
  }
  if (uniqueFiles.length === 0) return;

  const filePaths = uniqueFiles.map((f) => f.fullPath);
  const iconDataUrl = customGroupLabel
    ? createDragBadgeDataUrl(filePaths.length, customGroupLabel)
    : createSquareThumbnailDragDataUrl(uniqueFiles[0], previewImg, filePaths.length);

  markOutboundNativeDragStarted();
  window.kimp.startNativeFileDrag({ filePaths, iconDataUrl });
}

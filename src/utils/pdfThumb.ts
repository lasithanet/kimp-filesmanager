import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerCode from 'pdfjs-dist/build/pdf.worker.min.mjs?raw';

// Create a Blob URL worker so PDF.js works reliably under Electron's file:// origin
const workerBlob = new Blob([pdfWorkerCode], { type: 'text/javascript' });
pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(workerBlob);

const pdfThumbCache = new Map<string, string | null>();
const MAX_CACHE = 200;

let activeJobs = 0;
const MAX_CONCURRENT = 2;
const queue: Array<() => void> = [];

function acquire(): Promise<void> {
  if (activeJobs < MAX_CONCURRENT) {
    activeJobs++;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    queue.push(() => {
      activeJobs++;
      resolve();
    });
  });
}

function release(): void {
  activeJobs = Math.max(0, activeJobs - 1);
  const next = queue.shift();
  if (next) next();
}

export async function renderPdfPageThumbnail(
  rawUrl: string,
  cacheKey: string
): Promise<string | null> {
  if (pdfThumbCache.has(cacheKey)) {
    return pdfThumbCache.get(cacheKey) ?? null;
  }

  await acquire();
  try {
    if (pdfThumbCache.has(cacheKey)) {
      return pdfThumbCache.get(cacheKey) ?? null;
    }

    const res = await fetch(rawUrl);
    if (!res.ok) {
      pdfThumbCache.set(cacheKey, null);
      return null;
    }
    const arrayBuffer = await res.arrayBuffer();

    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(arrayBuffer),
      disableAutoFetch: true,
      disableStream: true,
    });

    const pdf = await loadingTask.promise;
    const page = await pdf.getPage(1);

    const baseViewport = page.getViewport({ scale: 1 });
    const targetWidth = 420;
    const scale = Math.min(2, targetWidth / Math.max(1, baseViewport.width));
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      await loadingTask.destroy();
      return null;
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);

    page.cleanup();
    await loadingTask.destroy();

    if (pdfThumbCache.size >= MAX_CACHE) {
      const oldest = pdfThumbCache.keys().next().value;
      if (oldest) pdfThumbCache.delete(oldest);
    }
    pdfThumbCache.set(cacheKey, dataUrl);
    return dataUrl;
  } catch (err) {
    console.warn('[pdfThumb] Failed to render PDF/AI thumbnail:', err);
    pdfThumbCache.set(cacheKey, null);
    return null;
  } finally {
    release();
  }
}

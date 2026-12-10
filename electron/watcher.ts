import chokidar, { FSWatcher } from 'chokidar';
import path from 'node:path';

export interface WatchChangePayload {
  rootDir: string;
  event: string;
  changedPath: string;
}

const IGNORED_BASENAMES = new Set([
  '.ds_store',
  'thumbs.db',
  'desktop.ini',
  '.localized',
  '.git',
  'node_modules',
  '__macosx',
  '$recycle.bin',
  'system volume information',
]);

export class WorkspaceWatcher {
  private watcher: FSWatcher | null = null;
  private activeRoot: string | null = null;
  private debounceTimer: NodeJS.Timeout | null = null;
  private lastPayload: WatchChangePayload | null = null;

  async start(
    rootDir: string,
    onChange: (payload: WatchChangePayload) => void
  ): Promise<void> {
    await this.stop();

    const resolvedRoot = path.resolve(rootDir);
    this.activeRoot = resolvedRoot;

    this.watcher = chokidar.watch(resolvedRoot, {
      ignoreInitial: true,
      persistent: true,
      usePolling: false,
      ignored: (filePath: string) => {
        const base = path.basename(filePath).toLowerCase();
        if (
          IGNORED_BASENAMES.has(base) ||
          base.startsWith('~$') ||
          base.endsWith('.tmp') ||
          base.endsWith('.crdownload') ||
          base.endsWith('.part')
        ) {
          return true;
        }
        return false;
      },
    });

    const emitDebounced = (event: string, changedPath: string, delayMs: number) => {
      if (!this.activeRoot) return;
      this.lastPayload = { rootDir: this.activeRoot, event, changedPath };

      if (this.debounceTimer) {
        clearTimeout(this.debounceTimer);
      }
      this.debounceTimer = setTimeout(() => {
        if (this.lastPayload) {
          onChange(this.lastPayload);
          this.lastPayload = null;
        }
        this.debounceTimer = null;
      }, delayMs);
    };

    // Structural events (add/remove file or folder) refresh quickly (450ms);
    // in-place file content writes are heavily debounced (2000ms) to avoid thrashing during saves.
    this.watcher
      .on('add', (p) => emitDebounced('add', p, 450))
      .on('unlink', (p) => emitDebounced('unlink', p, 450))
      .on('addDir', (p) => emitDebounced('addDir', p, 450))
      .on('unlinkDir', (p) => emitDebounced('unlinkDir', p, 450))
      .on('change', (p) => emitDebounced('change', p, 2000))
      .on('error', (err) => {
        console.warn('[kimp-watcher] Watch error:', err);
      });
  }

  async stop(): Promise<void> {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    this.lastPayload = null;
    this.activeRoot = null;

    if (this.watcher) {
      const current = this.watcher;
      this.watcher = null;
      await current.close();
    }
  }
}
